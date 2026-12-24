import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { createPool, initSchema } from '../src/db/pool.js';
import { SlidingWindowLimiter } from '../src/routes/chat.js';
import { WsHub } from '../src/ws/hub.js';

describe('Phase 6: Fan chat rate limiting, moderation, broadcast, and XSS safety', () => {
  const db = createPool();
  const matchId = `chat_test_${Date.now()}`;
  const emailPrefix = `chat_user_${Date.now()}`;
  let currentTime = 1_000_000;
  let llmBehavior = 'down'; // 'down' | 'block' | 'allow'

  const fakeLlm = {
    isConfigured: () => llmBehavior !== 'none',
    generateText: async () => {
      if (llmBehavior === 'down') throw new Error('LLM unavailable');
      if (llmBehavior === 'block') return 'BLOCK';
      return 'ALLOW';
    },
  };

  let app;
  let server;
  let hub;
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
    const limiter = new SlidingWindowLimiter({
      maxRequests: 5,
      windowMs: 10_000,
      now: () => currentTime,
    });

    app = createApp({ db, hub, llm: fakeLlm, chatLimiter: limiter });
    server = http.createServer(app);
    hub.attach(server);
    await new Promise((resolve) => server.listen(0, resolve));
    port = server.address().port;

    const u1 = await request(app)
      .post('/api/auth/signup')
      .send({ email: `${emailPrefix}_1@example.com`, name: 'Chatter One', password: 'password123' });
    fanToken = u1.body.token;

    const u2 = await request(app)
      .post('/api/auth/signup')
      .send({ email: `${emailPrefix}_2@example.com`, name: 'Chatter Two', password: 'password123' });
    fan2Token = u2.body.token;
  });

  afterAll(async () => {
    hub.stop();
    await new Promise((resolve) => server.close(resolve));
    await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await db.query('DELETE FROM users WHERE email LIKE $1', [`${emailPrefix}%`]);
    await db.end();
  });

  it('allows 5 messages in 10s, rejects 6th with 429, and allows again after the window', async () => {
    llmBehavior = 'allow';

    for (let i = 1; i <= 5; i += 1) {
      const res = await request(app)
        .post(`/api/matches/${matchId}/chat`)
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Great shot #${i}!` });
      expect(res.status).toBe(201);
      currentTime += 1000;
    }

    // 6th message within 10s window -> 429
    const sixth = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Too fast!' });
    expect(sixth.status).toBe(429);

    // Advance past the 10s sliding window for the first message -> allowed again
    currentTime += 6000;
    const afterWindow = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Back after window!' });
    expect(afterWindow.status).toBe(201);
  });

  it('rejects abuse with 422 (both when LLM is down via word list and when LLM blocks) and does not store or broadcast', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=0`);
    const wsMessages = [];
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.type === 'chat') wsMessages.push(m);
    });
    await new Promise((resolve) => ws.on('open', resolve));

    // Wait briefly so WS client finishes replay and sets ready = true
    await new Promise((r) => setTimeout(r, 80));

    // 1) LLM down -> word list still catches abuse
    llmBehavior = 'down';
    const abusiveRes = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: 'You are a fucking idiot' });
    expect(abusiveRes.status).toBe(422);

    // 2) LLM up and flags subtle harassment
    llmBehavior = 'block';
    const llmBlockedRes = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: 'Subtle toxic harassment message' });
    expect(llmBlockedRes.status).toBe(422);

    // 3) Clean message with <script> tag is stored literally as plain text and broadcast
    llmBehavior = 'allow';
    const xssPayload = '<script>alert("xss")</script> Go India!';
    const cleanRes = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: xssPayload });
    expect(cleanRes.status).toBe(201);
    expect(cleanRes.body.message.text).toBe(xssPayload);

    await new Promise((r) => setTimeout(r, 100));
    ws.close();

    // Only the clean message was broadcast; neither abusive message was broadcast or stored
    expect(wsMessages.length).toBe(1);
    expect(wsMessages[0].text).toBe(xssPayload);

    const dbMsgs = await db.query(
      'SELECT text FROM messages WHERE match_id = $1 AND text LIKE $2 OR text LIKE $3',
      [matchId, '%fucking%', '%Subtle toxic%']
    );
    expect(dbMsgs.rowCount).toBe(0);
  });
});
