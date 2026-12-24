import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { createAuthRouter } from './routes/auth.js';
import { createMatchesRouter } from './routes/matches.js';
import { MatchRunner } from './sim/runner.js';

export function createApp({ db = pool, runners = null } = {}) {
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

  return app;
}
