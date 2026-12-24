import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { generateInningsSummary } from '../src/ai/summary.js';
import { createPool, initSchema } from '../src/db/pool.js';
import { MatchRunner } from '../src/sim/runner.js';
import { WsHub } from '../src/ws/hub.js';
import { RedisFanoutBus } from '../src/ws/redisBus.js';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6381';

describe('Phase 10: Bonus G1 (Redis multi-instance fan-out) & G2 (Innings summary)', () => {
  const db = createPool();
  const matchId = `bonus_test_${Date.now()}`;

  let busA;
  let busB;
  let hubA;
  let hubB;
  let serverA;
  let serverB;
  let portA;
  let portB;
  let runnerA;

  beforeAll(async () => {
    await initSchema(db);
    await db.query(
      `INSERT INTO matches (id, teams, status, cycle) VALUES ($1, $2::jsonb, 'live', 1)`,
      [matchId, JSON.stringify(['India', 'Australia'])]
    );

    hubA = new WsHub({ db, pingIntervalMs: 60_000, logSendTime: false });
    hubB = new WsHub({ db, pingIntervalMs: 60_000, logSendTime: false });

    busA = new RedisFanoutBus({ redisUrl: REDIS_URL, instanceId: 'instance-A' });
    busB = new RedisFanoutBus({ redisUrl: REDIS_URL, instanceId: 'instance-B' });

    await busA.connect((mId, payload) => hubA.broadcastLocal(mId, payload));
    await busB.connect((mId, payload) => hubB.broadcastLocal(mId, payload));

    hubA.onBroadcast = (mId, payload) => busA.publish(mId, payload);
    hubB.onBroadcast = (mId, payload) => busB.publish(mId, payload);

    serverA = http.createServer();
    serverB = http.createServer();
    hubA.attach(serverA);
    hubB.attach(serverB);

    await Promise.all([
      new Promise((r) => serverA.listen(0, r)),
      new Promise((r) => serverB.listen(0, r)),
    ]);
    portA = serverA.address().port;
    portB = serverB.address().port;

    runnerA = new MatchRunner({
      db,
      matchId,
      intervalMs: 60_000,
      onBall: (ball) => hubA.broadcastBall(ball),
    });
    await runnerA.loadState();
  });

  afterAll(async () => {
    runnerA?.stop();
    hubA?.stop();
    hubB?.stop();
    await busA?.close();
    await busB?.close();
    await Promise.allSettled([
      new Promise((r) => serverA.close(r)),
      new Promise((r) => serverB.close(r)),
    ]);
    await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await db.end();
  });

  it('G1: enforces single leader lock and fans out balls to clients on two separate instances', async () => {
    // Only one instance acquires the simulator leader lock
    const leaderA = await busA.tryAcquireOrRenewLeader(matchId, 5000);
    const leaderB = await busB.tryAcquireOrRenewLeader(matchId, 5000);
    expect(leaderA).toBe(true);
    expect(leaderB).toBe(false);

    // Connect Client 1 to Instance A and Client 2 to Instance B
    const wsA = new WebSocket(`ws://127.0.0.1:${portA}/ws?matchId=${matchId}&since=0`);
    const wsB = new WebSocket(`ws://127.0.0.1:${portB}/ws?matchId=${matchId}&since=0`);
    const seqsA = [];
    const seqsB = [];

    wsA.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.type === 'ball') seqsA.push(m.seq);
    });
    wsB.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.type === 'ball') seqsB.push(m.seq);
    });

    await Promise.all([
      new Promise((r) => wsA.on('open', r)),
      new Promise((r) => wsB.on('open', r)),
    ]);
    await new Promise((r) => setTimeout(r, 80));

    // Only leader Instance A runs the simulator
    await runnerA.simulate(4);
    await new Promise((r) => setTimeout(r, 200));

    wsA.close();
    wsB.close();

    expect(seqsA).toEqual([1, 2, 3, 4]);
    expect(seqsB).toEqual([1, 2, 3, 4]);
  });

  it('G2: generates 3 grounded innings highlights and rejects hallucinated LLM numbers', async () => {
    const rogueLlm = {
      isConfigured: () => true,
      generateText: async () =>
        JSON.stringify([
          'India finished with 999 runs!',
          'Someone hit 500 sixes!',
          'Bowler took 12 wickets!',
        ]),
    };

    const summary = await generateInningsSummary({
      db,
      matchId,
      cycle: 1,
      innings: 1,
      llm: rogueLlm,
    });

    expect(summary).toBeTruthy();
    expect(summary.type).toBe('innings_summary');
    expect(summary.highlights.length).toBe(3);
    // Rogue hallucinated numbers must be rejected in favor of DB-grounded highlights
    expect(summary.highlights.join(' ')).not.toContain('999');
    expect(summary.highlights.join(' ')).not.toContain('500');
  });
});
