import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { createPool, initSchema, seedAdmin, seedDemoMatch } from '../src/db/pool.js';

describe('Phase 2: Auth and Roles', () => {
  const db = createPool();
  const app = createApp({ db });
  const testPrefix = `auth_test_${Date.now()}`;

  beforeAll(async () => {
    await initSchema(db);
    await seedDemoMatch(db);
    await seedAdmin(db);
  });

  afterAll(async () => {
    await db.query('DELETE FROM users WHERE email LIKE $1', [`${testPrefix}%`]);
    await db.end();
  });

  it('sign up, then log in returns token and never returns password hash', async () => {
    const email = `${testPrefix}_1@example.com`;
    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ email, name: 'Fan One', password: 'secret123' });

    expect(signup.status).toBe(201);
    expect(signup.body.token).toBeTruthy();
    expect(signup.body.user).toMatchObject({ email, name: 'Fan One', role: 'fan' });
    expect(signup.body.user.password_hash).toBeUndefined();
    expect(signup.body.user.passwordHash).toBeUndefined();

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'secret123' });

    expect(login.status).toBe(200);
    expect(login.body.token).toBeTruthy();
    expect(login.body.user).toMatchObject({ email, name: 'Fan One', role: 'fan' });
    expect(login.body.user.password_hash).toBeUndefined();
  });

  it('rejects duplicate email with 409', async () => {
    const email = `${testPrefix}_dup@example.com`;
    const first = await request(app)
      .post('/api/auth/signup')
      .send({ email, name: 'Dup One', password: 'secret123' });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/auth/signup')
      .send({ email, name: 'Dup Two', password: 'secret123' });
    expect(second.status).toBe(409);
  });

  it('rejects wrong password with 401', async () => {
    const email = `${testPrefix}_wrongpw@example.com`;
    await request(app)
      .post('/api/auth/signup')
      .send({ email, name: 'Wrong PW', password: 'correctpassword' });

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'wrongpassword' });
    expect(login.status).toBe(401);
  });

  it('ignores role: "admin" in signup body and creates a fan', async () => {
    const email = `${testPrefix}_escalation@example.com`;
    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ email, name: 'Sneaky Fan', password: 'secret123', role: 'admin' });

    expect(signup.status).toBe(201);
    expect(signup.body.user.role).toBe('fan');

    const res = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${signup.body.token}`);
    expect(res.status).toBe(403);
  });

  it('returns 403 when a fan calls /api/matches/demo/simulate, and 200 for seeded admin', async () => {
    const email = `${testPrefix}_fan@example.com`;
    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ email, name: 'Regular Fan', password: 'secret123' });

    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${signup.body.token}`);
    expect(fanRes.status).toBe(403);

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: config.adminEmail, password: config.adminPassword });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');

    const adminRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    expect(adminRes.status).toBe(200);
  });

  it('returns 401 when no token is supplied on a protected route', async () => {
    const res1 = await request(app).post('/api/matches/demo/simulate');
    expect(res1.status).toBe(401);

    const res2 = await request(app).get('/api/auth/me');
    expect(res2.status).toBe(401);
  });
});
