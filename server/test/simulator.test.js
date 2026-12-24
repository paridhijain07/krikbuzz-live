import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createPool, initSchema } from '../src/db/pool.js';
import { MatchRunner } from '../src/sim/runner.js';

describe('Phase 3: Simulator, cycles, restart recovery, and balls feed', () => {
  const db = createPool();
  const matchId = `sim_test_${Date.now()}`;
  const runner = new MatchRunner({ db, matchId, intervalMs: 60_000, cycleRetentionCount: 0 });
  const app = createApp({ db, runners: new Map([[matchId, runner]]) });

  beforeAll(async () => {
    await initSchema(db);
    await db.query(
      `INSERT INTO matches (id, teams, status, cycle) VALUES ($1, $2::jsonb, 'live', 1)`,
      [matchId, JSON.stringify(['India', 'Australia'])]
    );
  });

  afterAll(async () => {
    runner.stop();
    await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await db.end();
  });

  it('runs through two full cycles with no gap or repeat in seq, including after a restart', async () => {
    // Deterministic seeded PRNG so test is fast & reproducible
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const collected = [];
    let restarted = false;
    let activeRunner = runner;

    // Run until we are well into cycle 3 (i.e. completed 2 full cycles!)
    while (collected.length < 700) {
      const ball = await activeRunner.stepOnce({ rng });
      collected.push(ball);

      // Simulate a server restart midway through cycle 1
      if (!restarted && collected.length === 85) {
        restarted = true;
        activeRunner = new MatchRunner({ db, matchId, intervalMs: 60_000, cycleRetentionCount: 0 });
        await activeRunner.loadState();
      }

      if (ball.cycle >= 3) break;
    }

    expect(collected[collected.length - 1].cycle).toBe(3);

    // Verify seq is strictly 1, 2, 3, ..., N with zero gaps and zero repeats
    for (let i = 0; i < collected.length; i += 1) {
      expect(collected[i].seq).toBe(i + 1);
      expect(typeof collected[i].seq).toBe('number');
    }

    // Verify DB agrees
    const dbRes = await db.query(
      'SELECT seq FROM balls WHERE match_id = $1 ORDER BY seq ASC',
      [matchId]
    );
    expect(dbRes.rowCount).toBe(collected.length);
    for (let i = 0; i < dbRes.rows.length; i += 1) {
      expect(dbRes.rows[i].seq).toBe(i + 1);
    }
  });

  it('GET /api/matches/:id/balls?since=N returns only seq > N in ascending order', async () => {
    const since = 10;
    const res = await request(app).get(`/api/matches/${matchId}/balls?since=${since}`);
    expect(res.status).toBe(200);
    expect(res.body.balls.length).toBeGreaterThan(0);

    for (let i = 0; i < res.body.balls.length; i += 1) {
      const b = res.body.balls[i];
      expect(b.seq).toBeGreaterThan(since);
      if (i > 0) {
        expect(b.seq).toBe(res.body.balls[i - 1].seq + 1);
      }
    }

    const matchesRes = await request(app).get('/api/matches');
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.matches.some((m) => m.id === matchId)).toBe(true);
  });
});
