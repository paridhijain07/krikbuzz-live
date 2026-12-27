import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { initSchema, pool, seedDemoMatch } from '../src/db/pool.js';

describe('Phase 1: Health and Schema', () => {
  const app = createApp({ db: pool });

  beforeAll(async () => {
    await initSchema(pool);
    await seedDemoMatch(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('creates all required tables and seeds demo match', async () => {
    const tablesRes = await pool.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name`
    );
    const names = tablesRes.rows.map((r) => r.table_name);
    for (const table of ['balls', 'matches', 'messages', 'overs', 'predictions', 'users']) {
      expect(names).toContain(table);
    }

    const matchRes = await pool.query('SELECT id, teams, status, cycle FROM matches WHERE id = $1', ['demo']);
    expect(matchRes.rowCount).toBe(1);
    expect(matchRes.rows[0].id).toBe('demo');
    expect(matchRes.rows[0].cycle).toBeGreaterThanOrEqual(1);
  });
});
