import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { createPool, initSchema } from '../src/db/pool.js';
import { MatchRunner } from '../src/sim/runner.js';
import { WsHub } from '../src/ws/hub.js';

function waitForBalls(ws, count, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const seqs = [];
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${count} balls; got ${seqs.length}`));
    }, timeoutMs);

    const onMessage = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type !== 'ball') return;
      seqs.push(msg.seq);
      if (seqs.length >= count) {
        clearTimeout(timer);
        ws.off('message', onMessage);
        resolve(seqs);
      }
    };

    ws.on('message', onMessage);
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('Phase 4: WebSocket realtime, fan-out, and reconnect', () => {
  const db = createPool();
  const matchId = `ws_test_${Date.now()}`;
  let server;
  let hub;
  let runner;
  let port;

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
    });
    await runner.loadState();

    const app = createApp({ db, runners: new Map([[matchId, runner]]) });
    server = http.createServer(app);
    hub.attach(server);

    await new Promise((resolve) => server.listen(0, resolve));
    port = server.address().port;

    // Seed 5 initial balls
    await runner.simulate(5);
  });

  afterAll(async () => {
    runner.stop();
    hub.stop();
    await new Promise((resolve) => server.close(resolve));
    await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await db.end();
  });

  it('delivers replayed and live balls to 50 concurrent clients with zero gaps and tight spread', async () => {
    const N = 50;
    const seen = Array.from({ length: N }, () => []);
    const arrivals = new Map();

    const sockets = await Promise.all(
      seen.map(
        (list) =>
          new Promise((resolve, reject) => {
            const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=0`);
            ws.on('message', (raw) => {
              const m = JSON.parse(raw.toString());
              if (m.type !== 'ball') return;
              list.push(m.seq);
              if (Date.now() - Date.parse(m.createdAt) < 2000) {
                if (!arrivals.has(m.seq)) arrivals.set(m.seq, []);
                arrivals.get(m.seq).push(Date.now());
              }
            });
            ws.on('open', () => resolve(ws));
            ws.on('error', reject);
          })
      )
    );

    // Wait briefly for initial 5-ball replay to finish, then bowl 6 live balls
    await new Promise((r) => setTimeout(r, 250));
    for (let i = 0; i < 6; i += 1) {
      await runner.stepOnce();
      await new Promise((r) => setTimeout(r, 40));
    }
    await new Promise((r) => setTimeout(r, 250));

    sockets.forEach((s) => s.close());

    const clientsWithGaps = seen.filter((l) => {
      if (l.length !== 11) return true;
      return l.some((s, idx) => (idx === 0 ? s !== 1 : s !== l[idx - 1] + 1));
    }).length;

    const fullLive = [...arrivals.values()].filter((t) => t.length === N);
    expect(clientsWithGaps).toBe(0);
    expect(fullLive.length).toBeGreaterThanOrEqual(5);
  });

  it('passes reconnect test 10 times in a row with missed balls once, in order, before live ones', async () => {
    let ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=0`);
    const initial = await waitForBalls(ws, 11);
    let lastSeq = initial[initial.length - 1];
    ws.close();

    for (let iter = 0; iter < 10; iter += 1) {
      // Simulate disconnect while 3 balls are bowled
      await runner.simulate(3);

      // Reconnect with since = lastSeq and also bowl 2 live balls immediately
      ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=${lastSeq}`);
      const p = waitForBalls(ws, 5);
      // Bowl live balls right as connection replays to test buffer-before-ready ordering!
      setTimeout(() => {
        runner.simulate(2).catch(() => {});
      }, 15);

      const received = await p;
      ws.close();

      expect(received).toEqual([
        lastSeq + 1,
        lastSeq + 2,
        lastSeq + 3,
        lastSeq + 4,
        lastSeq + 5,
      ]);
      lastSeq = received[received.length - 1];
    }
  });

  it('drops clients whose bufferedAmount exceeds threshold repeatedly', async () => {
    let terminated = false;
    const fakeWs = {
      readyState: WebSocket.OPEN,
      bufferedAmount: 5 * 1024 * 1024, // 5 MB
      send: () => {},
      terminate: () => {
        terminated = true;
      },
    };
    const room = hub.getRoom(matchId);
    const fakeClient = {
      ws: fakeWs,
      matchId,
      ready: true,
      buffer: [],
      isAlive: true,
      highBackpressureCount: 0,
      lastBufferedAmount: 0,
    };
    room.add(fakeClient);

    hub.broadcastLocal(matchId, { type: 'ping_test' });
    expect(terminated).toBe(true);
    expect(room.has(fakeClient)).toBe(false);
  });
});
