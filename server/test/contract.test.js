import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createLlmClient } from '../src/ai/llm.js';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { createPool, initSchema, seedAdmin } from '../src/db/pool.js';
import { createRateLimitMiddleware } from '../src/middleware/rateLimit.js';
import { SlidingWindowLimiter } from '../src/routes/chat.js';
import { MatchRunner } from '../src/sim/runner.js';

describe('Phase 9: API Contract & Hardening Tests', () => {
  const db = createPool();
  const matchId = `contract_test_${Date.now()}`;
  const email = `contract_${Date.now()}@example.com`;
  const noKeyLlm = createLlmClient({ apiKey: '' });

  const runner = new MatchRunner({ db, matchId, intervalMs: 60_000 });
  const app = createApp({
    db,
    runners: new Map([[matchId, runner]]),
    llm: noKeyLlm,
    askLimiter: new SlidingWindowLimiter({ maxRequests: 20, windowMs: 60_000 }),
  });

  let fanToken;
  let adminToken;

  beforeAll(async () => {
    await initSchema(db);
    await seedAdmin(db);
    await db.query(
      `INSERT INTO matches (id, teams, status, cycle) VALUES ($1, $2::jsonb, 'live', 1)`,
      [matchId, JSON.stringify(['India', 'Australia'])]
    );
    await runner.loadState();

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: config.adminEmail, password: config.adminPassword });
    adminToken = adminLogin.body.token;
  });

  afterAll(async () => {
    runner.stop();
    await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await db.query('DELETE FROM users WHERE email = $1', [email]);
    await db.end();
  });

  it('verifies exact response contracts across every endpoint', async () => {
    // 1. Health
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: 'ok' });
    expect(health.headers['x-content-type-options']).toBe('nosniff');

    // 2. Auth signup + login + me
    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ email, name: 'Contract Fan', password: 'password123' });
    expect(signup.status).toBe(201);
    expect(Object.keys(signup.body).sort()).toEqual(['token', 'user']);
    expect(Object.keys(signup.body.user).sort()).toEqual(['email', 'id', 'name', 'role']);
    fanToken = signup.body.token;

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'password123' });
    expect(login.status).toBe(200);
    expect(Object.keys(login.body).sort()).toEqual(['token', 'user']);

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);

    // 3. Matches list & match detail
    const matches = await request(app).get('/api/matches');
    expect(matches.status).toBe(200);
    expect(Array.isArray(matches.body.matches)).toBe(true);

    const detail = await request(app).get(`/api/matches/${matchId}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({
      id: matchId,
      teams: ['India', 'Australia'],
      status: 'live',
      cycle: 1,
      openOver: 1,
    });
    expect(detail.body.scoreboard).toBeDefined();

    // 4. Predictions open & submit
    const open = await request(app).get(`/api/matches/${matchId}/predictions/open`);
    expect(open.status).toBe(200);
    expect(open.body.openOver).toBe(1);
    expect(open.body.buckets).toEqual(['0-5', '6-10', '11+']);

    const pred = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ over: 1, bucket: '6-10' });
    expect(pred.status).toBe(201);
    expect(pred.body.prediction).toMatchObject({
      matchId,
      cycle: 1,
      innings: 1,
      over: 1,
      bucket: '6-10',
    });

    // 5. Admin simulate & balls feed
    const sim = await request(app)
      .post(`/api/matches/${matchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 3 });
    expect(sim.status).toBe(200);
    expect(sim.body.simulated).toBe(3);
    expect(sim.body.lastSeq).toBe(3);

    const balls = await request(app).get(`/api/matches/${matchId}/balls?since=0`);
    expect(balls.status).toBe(200);
    expect(balls.body.matchId).toBe(matchId);
    expect(balls.body.balls.length).toBe(3);
    expect(Object.keys(balls.body.balls[0]).sort()).toEqual([
      'ball',
      'batter',
      'bowler',
      'commentary',
      'createdAt',
      'cycle',
      'extraType',
      'innings',
      'legal',
      'matchId',
      'over',
      'runs',
      'seq',
      'wicket',
    ]);

    // 6. Leaderboard
    const lb = await request(app).get(`/api/matches/${matchId}/leaderboard`);
    expect(lb.status).toBe(200);
    expect(lb.body.matchId).toBe(matchId);
    expect(Array.isArray(lb.body.leaderboard)).toBe(true);

    // 7. Chat POST & GET
    const chatPost = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Hello contract test!' });
    expect(chatPost.status).toBe(201);
    expect(chatPost.body.message).toMatchObject({
      matchId,
      userName: 'Contract Fan',
      text: 'Hello contract test!',
    });

    const chatGet = await request(app).get(`/api/matches/${matchId}/chat`);
    expect(chatGet.status).toBe(200);
    expect(chatGet.body.messages.length).toBeGreaterThanOrEqual(1);

    // 8. Ask
    const ask = await request(app)
      .post(`/api/matches/${matchId}/ask`)
      .send({ question: 'What is the match situation?' });
    expect(ask.status).toBe(200);
    expect(ask.body).toMatchObject({
      matchId,
      cycle: 1,
      intent: 'match_situation',
      grounded: true,
    });
    expect(typeof ask.body.answer).toBe('string');
  });

  it('enforces rate limits on auth and ask endpoints and rejects malformed JSON cleanly', async () => {
    const strictApp = createApp({
      db,
      runners: new Map([[matchId, runner]]),
      llm: noKeyLlm,
      authRateLimit: createRateLimitMiddleware({ maxRequests: 2, windowMs: 60_000 }),
      askLimiter: new SlidingWindowLimiter({ maxRequests: 2, windowMs: 60_000 }),
    });

    await request(strictApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'wrong' });
    await request(strictApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'wrong' });
    const thirdAuth = await request(strictApp)
      .post('/api/auth/login')
      .send({ email: 'a@b.com', password: 'wrong' });
    expect(thirdAuth.status).toBe(429);

    await request(strictApp).post(`/api/matches/${matchId}/ask`).send({ question: 'How many sixes?' });
    await request(strictApp).post(`/api/matches/${matchId}/ask`).send({ question: 'How many sixes?' });
    const thirdAsk = await request(strictApp)
      .post(`/api/matches/${matchId}/ask`)
      .send({ question: 'How many sixes?' });
    expect(thirdAsk.status).toBe(429);

    const badJson = await request(strictApp)
      .post(`/api/matches/${matchId}/ask`)
      .set('Content-Type', 'application/json')
      .send('{not valid json');
    expect(badJson.status).toBe(400);
  });
});
