import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { createPool, initSchema, seedAdmin } from '../src/db/pool.js';
import { scoreOverPredictions } from '../src/routes/predictions.js';
import { MatchRunner } from '../src/sim/runner.js';
import { WsHub } from '../src/ws/hub.js';

describe('Broadcast & Engagement Extras: Poll, Streaks, Viewer Stats, Admin Controls', () => {
  const db = createPool();
  const matchId = `extras_test_${Date.now()}`;
  const email = `streak_${Date.now()}@example.com`;
  let app;
  let server;
  let hub;
  let runner;
  let port;
  let adminToken;
  let fanToken;

  beforeAll(async () => {
    await initSchema(db);
    await seedAdmin(db);
    await db.query(
      `INSERT INTO matches (id, teams, status, cycle) VALUES ($1, $2::jsonb, 'live', 1)`,
      [matchId, JSON.stringify(['India', 'Australia'])]
    );

    hub = new WsHub({ db, pingIntervalMs: 60_000, logSendTime: false });
    runner = new MatchRunner({ db, matchId, intervalMs: 2500 });
    await runner.loadState();

    app = createApp({ db, runners: new Map([[matchId, runner]]), hub });
    server = http.createServer(app);
    hub.attach(server);
    await new Promise((r) => server.listen(0, r));
    port = server.address().port;

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: config.adminEmail, password: config.adminPassword });
    adminToken = adminLogin.body.token;

    const fanSignup = await request(app)
      .post('/api/auth/signup')
      .send({ email, name: 'Streak Fan', password: 'password123' });
    fanToken = fanSignup.body.token;
  });

  afterAll(async () => {
    runner.stop();
    hub.stop();
    await new Promise((r) => server.close(r));
    await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await db.query('DELETE FROM users WHERE email = $1', [email]);
    await db.end();
  });

  it('records live fan poll votes and broadcasts updates over WebSocket', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=0`);
    const pollEvtPromise = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('No poll WS broadcast')), 4000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'poll') {
          clearTimeout(t);
          resolve(msg);
        }
      });
    });
    await new Promise((r) => ws.on('open', r));
    await new Promise((r) => setTimeout(r, 60));

    const statsRes = await request(app).get(`/api/matches/${matchId}/stats`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.viewerCount).toBe(1);

    const voteRes = await request(app)
      .post(`/api/matches/${matchId}/poll/vote`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ optionId: 'team0' });
    expect(voteRes.status).toBe(200);
    expect(voteRes.body.totalVotes).toBe(1);
    expect(voteRes.body.options[0]).toMatchObject({ id: 'team0', votes: 1, pct: 100 });

    const wsEvt = await pollEvtPromise;
    ws.close();
    expect(wsEvt.totalVotes).toBe(1);
    expect(wsEvt.options[0].votes).toBe(1);
  });

  it('computes consecutive prediction streaks and accuracy on the leaderboard', async () => {
    const userRes = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    const userId = userRes.rows[0].id;

    // Insert 3 overs of predictions: Over 1 miss (0), Over 2 hit (+3), Over 3 exact (+10) -> streak = 2, accuracy = 67%
    await db.query(
      `INSERT INTO predictions (user_id, match_id, cycle, innings, over, bucket)
       VALUES ($1, $2, 1, 1, 1, '0-5'),
              ($1, $2, 1, 1, 2, '6-10'),
              ($1, $2, 1, 1, 3, '11+')`,
      [userId, matchId]
    );
    await scoreOverPredictions(db, { matchId, cycle: 1, innings: 1, over: 1, runs: 14 }); // 0 pts
    await scoreOverPredictions(db, { matchId, cycle: 1, innings: 1, over: 2, runs: 4 });  // 3 pts
    await scoreOverPredictions(db, { matchId, cycle: 1, innings: 1, over: 3, runs: 13 }); // 10 pts

    const lbRes = await request(app).get(`/api/matches/${matchId}/leaderboard`);
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard[0]).toMatchObject({
      name: 'Streak Fan',
      points: 13,
      exactHits: 1,
      streak: 2,
      accuracy: 67,
    });
  });

  it('allows admin to change speed and pause/resume simulator while blocking fans', async () => {
    const fanAttempt = await request(app)
      .post(`/api/matches/${matchId}/controls`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ intervalMs: 1000 });
    expect(fanAttempt.status).toBe(403);

    const speedRes = await request(app)
      .post(`/api/matches/${matchId}/controls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ intervalMs: 1000, action: 'pause' });
    expect(speedRes.status).toBe(200);
    expect(speedRes.body).toMatchObject({ running: false, intervalMs: 1000 });
  });
});
