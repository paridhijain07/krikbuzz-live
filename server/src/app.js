import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { defaultLlm } from './ai/llm.js';
import { pool } from './db/pool.js';
import { createAuthRouter } from './routes/auth.js';
import { createAskRouter } from './routes/ask.js';
import { createChatRouter } from './routes/chat.js';
import { createMatchesRouter } from './routes/matches.js';
import { createPredictionsRouter } from './routes/predictions.js';
import { createRateLimitMiddleware } from './middleware/rateLimit.js';
import { MatchRunner } from './sim/runner.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST_DIR = path.resolve(__dirname, '../../web/dist');

export function createApp({
  db = pool,
  runners = null,
  hub = null,
  llm = defaultLlm,
  chatLimiter = undefined,
  askLimiter = null,
  authRateLimit = null,
} = {}) {
  const app = express();
  app.set('trust proxy', 1);

  const runnerMap = runners || new Map([['demo', new MatchRunner({ db, matchId: 'demo' })]]);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(','),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '64kb' }));

  app.locals.db = db;
  app.locals.runners = runnerMap;
  app.locals.hub = hub;

  app.get('/api/health', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch (err) {
      res.status(503).json({ status: 'error', message: err.message });
    }
  });

  const resolvedAuthLimit =
    authRateLimit ??
    createRateLimitMiddleware({
      maxRequests: 60,
      windowMs: 60_000,
      message: 'Too many authentication attempts. Please wait a minute.',
    });

  app.use('/api/auth', resolvedAuthLimit, createAuthRouter({ db }));
  app.use('/api/matches', createMatchesRouter({ db, runners: runnerMap, hub }));
  app.use('/api/matches', createPredictionsRouter({ db }));
  app.use('/api/matches', createChatRouter({ db, hub, llm, limiter: chatLimiter }));
  app.use('/api/matches', createAskRouter({ db, llm, rateLimiter: askLimiter }));

  if (fs.existsSync(WEB_DIST_DIR)) {
    app.use(express.static(WEB_DIST_DIR));
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(WEB_DIST_DIR, 'index.html'));
    });
  }

  // Handle malformed JSON and unexpected errors cleanly without leaking stack traces
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      return res.status(400).json({ error: 'Invalid JSON request body' });
    }
    console.error('Unhandled Express error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
