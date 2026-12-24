import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { createPool, initSchema } from '../src/db/pool.js';
import { getBucket, scorePrediction } from '../src/domain/scoring.js';
import { getLeaderboard, scoreOverPredictions } from '../src/routes/predictions.js';
import { MatchRunner } from '../src/sim/runner.js';
import { WsHub } from '../src/ws/hub.js';

describe('Phase 5: Predictions, locking, scoring, and leaderboard', () => {
  const db = createPool();
  const matchId = `pred_test_${Date.now()}`;
  const emailPrefix = `pred_user_${Date.now()}`;
  let app;
  let server;
  let hub;
  let runner;
  let port;
  let fanToken;
  let fan2Token;

  beforeAll(async () => {
    await initSchema(db);
    await db.query(
      `INSERT INTO matches (id, teams, status, cycle) VALUES ($1, $2::jsonb, 'live', 1)`,
      [matchId, JSON.stringify(['India', 'Australia'])]
    );

    hub = new WsHub({ db, pingIntervalMs: 60_000, logSendTime: false });
    runner = new MatchRunner({
      db,
      matchId,
      intervalMs: 60_000,
      onBall: (ball) => hub.broadcastBall(ball),
      onOverCompleted: async (overInfo) => {
        const scored = await scoreOverPredictions(db, overInfo);
        const leaderboard = await getLeaderboard(db, overInfo.matchId);
        hub.broadcast(overInfo.matchId, {
          type: 'leaderboard',
          ...overInfo,
          ...scored,
          leaderboard,
        });
      },
    });
    await runner.loadState();

    app = createApp({ db, runners: new Map([[matchId, runner]]), hub });
    server = http.createServer(app);
    hub.attach(server);
    await new Promise((resolve) => server.listen(0, resolve));
    port = server.address().port;

    const u1 = await request(app)
      .post('/api/auth/signup')
      .send({ email: `${emailPrefix}_1@example.com`, name: 'Predictor One', password: 'password123' });
    fanToken = u1.body.token;

    const u2 = await request(app)
      .post('/api/auth/signup')
      .send({ email: `${emailPrefix}_2@example.com`, name: 'Predictor Two', password: 'password123' });
    fan2Token = u2.body.token;
  });

  afterAll(async () => {
    runner.stop();
    hub.stop();
    await new Promise((resolve) => server.close(resolve));
    await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await db.query('DELETE FROM users WHERE email LIKE $1', [`${emailPrefix}%`]);
    await db.end();
  });

  it('maps totals 5, 6, 10, 11 to buckets 0-5, 6-10, 6-10, 11+ and scores 10/3/0', () => {
    expect(getBucket(5)).toBe('0-5');
    expect(getBucket(6)).toBe('6-10');
    expect(getBucket(10)).toBe('6-10');
    expect(getBucket(11)).toBe('11+');

    expect(scorePrediction('0-5', 5)).toBe(10);
    expect(scorePrediction('6-10', 5)).toBe(3);
    expect(scorePrediction('11+', 5)).toBe(0);
    expect(scorePrediction('0-5', 8)).toBe(3);
    expect(scorePrediction('6-10', 8)).toBe(10);
    expect(scorePrediction('11+', 8)).toBe(3);
    expect(scorePrediction('11+', 15)).toBe(10);
  });

  it('rejects invalid bucket with 400', async () => {
    const res = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ over: 1, bucket: '12-20' });
    expect(res.status).toBe(400);
  });

  it('rejects second prediction for same over with 409', async () => {
    const first = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ over: 1, bucket: '6-10' });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ over: 1, bucket: '0-5' });
    expect(second.status).toBe(409);
  });

  it('handles two identical concurrent requests by inserting exactly one row', async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/matches/${matchId}/predictions`)
        .set('Authorization', `Bearer ${fan2Token}`)
        .send({ over: 1, bucket: '0-5' }),
      request(app)
        .post(`/api/matches/${matchId}/predictions`)
        .set('Authorization', `Bearer ${fan2Token}`)
        .send({ over: 1, bucket: '0-5' }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const rows = await db.query(
      'SELECT COUNT(*)::int AS cnt FROM predictions WHERE match_id = $1 AND over = 1',
      [matchId]
    );
    expect(rows.rows[0].cnt).toBe(2); // fan1 + fan2 = 2 total
  });

  it('rejects prediction after over is locked (409), scores over, broadcasts leaderboard, and is idempotent on double scoring', async () => {
    // Subscribe a WS client to catch the leaderboard broadcast after over 1 finishes
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=0`);
    const wsLeaderboardPromise = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('No leaderboard WS event')), 5000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'leaderboard') {
          clearTimeout(t);
          resolve(msg);
        }
      });
    });
    await new Promise((resolve) => ws.on('open', resolve));

    // Bowl 1st ball of over 1 -> locks over 1
    await runner.stepOnce({ rng: () => 0.5 }); // single (1 run, legal)

    // Attempt to predict over 1 now -> must be rejected with 409!
    const u3 = await request(app)
      .post('/api/auth/signup')
      .send({ email: `${emailPrefix}_3@example.com`, name: 'Late Fan', password: 'password123' });

    const latePred = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${u3.body.token}`)
      .send({ over: 1, bucket: '0-5' });
    expect(latePred.status).toBe(409);

    // Next open over should now be 2
    const openRes = await request(app).get(`/api/matches/${matchId}/predictions/open`);
    expect(openRes.status).toBe(200);
    expect(openRes.body.openOver).toBe(2);

    // Finish remaining 5 legal balls of over 1 (each 1 run -> total 6 runs -> bucket '6-10')
    for (let i = 0; i < 5; i += 1) {
      await runner.stepOnce({ rng: () => 0.5 }); // 1 run legal ball
    }

    const wsMsg = await wsLeaderboardPromise;
    ws.close();

    expect(wsMsg.actualRuns).toBe(6);
    expect(wsMsg.actualBucket).toBe('6-10');
    expect(wsMsg.leaderboard.length).toBe(2);
    expect(wsMsg.leaderboard[0]).toMatchObject({ name: 'Predictor One', points: 10 });
    expect(wsMsg.leaderboard[1]).toMatchObject({ name: 'Predictor Two', points: 3 });

    // Run scoring job a second time -> totals must remain identical
    await scoreOverPredictions(db, {
      matchId,
      cycle: 1,
      innings: 1,
      over: 1,
      runs: 6,
    });

    const lbRes = await request(app).get(`/api/matches/${matchId}/leaderboard`);
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard[0]).toMatchObject({ name: 'Predictor One', points: 10 });
    expect(lbRes.body.leaderboard[1]).toMatchObject({ name: 'Predictor Two', points: 3 });
  });
});
