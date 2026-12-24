import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createPool(connectionString = config.databaseUrl) {
  return new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
  });
}

export const pool = createPool();

export async function initSchema(db = pool) {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');
  await db.query(sql);
}

export async function seedDemoMatch(db = pool) {
  await db.query(
    `INSERT INTO matches (id, teams, status, cycle)
     VALUES ($1, $2::jsonb, $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    ['demo', JSON.stringify(['India', 'Australia']), 'live', 1]
  );
}
