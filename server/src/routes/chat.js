import express from 'express';
import { defaultLlm } from '../ai/llm.js';
import { moderateMessage } from '../ai/moderation.js';
import { requireAuth } from '../middleware/auth.js';

export class SlidingWindowLimiter {
  constructor({ maxRequests = 5, windowMs = 10_000, now = () => Date.now() } = {}) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.now = now;
    this.buckets = new Map(); // key -> number[]
  }

  consume(key) {
    const current = this.now();
    const cutoff = current - this.windowMs;
    const list = (this.buckets.get(key) || []).filter((ts) => ts > cutoff);

    if (list.length >= this.maxRequests) {
      this.buckets.set(key, list);
      const oldest = list[0];
      const retryAfterMs = Math.max(1, oldest + this.windowMs - current);
      return { allowed: false, retryAfterMs };
    }

    list.push(current);
    this.buckets.set(key, list);
    return { allowed: true, retryAfterMs: 0 };
  }
}

export function createChatRouter({
  db,
  hub = null,
  llm = defaultLlm,
  limiter = new SlidingWindowLimiter({ maxRequests: 5, windowMs: 10_000 }),
}) {
  const router = express.Router({ mergeParams: true });

  router.get('/:id/chat', async (req, res) => {
    try {
      const matchId = req.params.id;
      const matchRes = await db.query('SELECT id FROM matches WHERE id = $1', [matchId]);
      if (matchRes.rowCount === 0) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const limitRaw = Number(req.query.limit ?? 50);
      const limit = Number.isInteger(limitRaw) ? Math.max(1, Math.min(200, limitRaw)) : 50;

      const msgRes = await db.query(
        `SELECT m.id, m.match_id, m.user_id, u.name AS user_name, m.text, m.created_at
         FROM messages m
         JOIN users u ON u.id = m.user_id
         WHERE m.match_id = $1
         ORDER BY m.created_at DESC, m.id DESC
         LIMIT $2`,
        [matchId, limit]
      );

      const messages = msgRes.rows.reverse().map((r) => ({
        id: r.id,
        matchId: r.match_id,
        userId: Number(r.user_id),
        userName: r.user_name,
        text: r.text,
        createdAt:
          r.created_at instanceof Date
            ? r.created_at.toISOString()
            : new Date(r.created_at).toISOString(),
      }));

      return res.json({ matchId, messages });
    } catch (err) {
      console.error('GET chat error:', err);
      return res.status(500).json({ error: 'Failed to load chat messages' });
    }
  });

  router.post('/:id/chat', requireAuth, async (req, res) => {
    try {
      const matchId = req.params.id;
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

      if (rawText.length < 1 || rawText.length > 300) {
        return res
          .status(400)
          .json({ error: 'Message text must be between 1 and 300 characters' });
      }

      const matchRes = await db.query('SELECT id FROM matches WHERE id = $1', [matchId]);
      if (matchRes.rowCount === 0) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const rate = limiter.consume(String(req.user.id));
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(Math.ceil(rate.retryAfterMs / 1000)));
        return res.status(429).json({
          error: 'Rate limit exceeded: maximum 5 messages per 10 seconds',
          retryAfterMs: rate.retryAfterMs,
        });
      }

      const mod = await moderateMessage(rawText, { llm });
      if (!mod.allowed) {
        return res.status(422).json({
          error: mod.reason || 'Message blocked by moderation',
          source: mod.source,
        });
      }

      const insertRes = await db.query(
        `INSERT INTO messages (match_id, user_id, text)
         VALUES ($1, $2, $3)
         RETURNING id, match_id, user_id, text, created_at`,
        [matchId, req.user.id, rawText]
      );

      const row = insertRes.rows[0];
      const message = {
        id: row.id,
        matchId: row.match_id,
        userId: Number(row.user_id),
        userName: req.user.name,
        text: row.text,
        createdAt:
          row.created_at instanceof Date
            ? row.created_at.toISOString()
            : new Date(row.created_at).toISOString(),
      };

      if (hub) {
        hub.broadcast(matchId, { type: 'chat', ...message });
      }

      return res.status(201).json({ message });
    } catch (err) {
      console.error('POST chat error:', err);
      return res.status(500).json({ error: 'Failed to send message' });
    }
  });

  return router;
}
