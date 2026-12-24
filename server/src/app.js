import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { pool } from './db/pool.js';

export function createApp({ db = pool } = {}) {
  const app = express();

  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(','),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '64kb' }));

  app.locals.db = db;

  app.get('/api/health', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch (err) {
      res.status(503).json({ status: 'error', message: err.message });
    }
  });

  return app;
}
