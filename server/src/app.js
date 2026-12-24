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
} = {}) {
  const app = express();

  const runnerMap = runners || new Map([['demo', new MatchRunner({ db, matchId: 'demo' })]]);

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

  app.use('/api/auth', createAuthRouter({ db }));
  app.use('/api/matches', createMatchesRouter({ db, runners: runnerMap }));
  app.use('/api/matches', createPredictionsRouter({ db }));
  app.use('/api/matches', createChatRouter({ db, hub, llm, limiter: chatLimiter }));
  app.use('/api/matches', createAskRouter({ db, llm, rateLimiter: askLimiter }));

  if (fs.existsSync(WEB_DIST_DIR)) {
    app.use(express.static(WEB_DIST_DIR));
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(WEB_DIST_DIR, 'index.html'));
    });
  }

  return app;
}
