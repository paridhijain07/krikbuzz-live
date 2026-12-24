import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

export const config = {
  port: Number(process.env.PORT || 3000),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgres://krikbuzz:krikbuzz@localhost:5434/krikbuzz',
  jwtSecret: process.env.JWT_SECRET || 'dev-insecure-jwt-secret-change-me',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'AdminPassword123!',
  llmApiKey: process.env.LLM_API_KEY || '',
  llmProvider: (process.env.LLM_PROVIDER || 'gemini').toLowerCase(),
  llmModel: process.env.LLM_MODEL || '',
  ballIntervalMs: Number(process.env.BALL_INTERVAL_MS || 2500),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  redisUrl: process.env.REDIS_URL || '',
  cycleRetentionCount: Number(process.env.CYCLE_RETENTION_COUNT || 20),
  nodeEnv: process.env.NODE_ENV || 'development',
};
