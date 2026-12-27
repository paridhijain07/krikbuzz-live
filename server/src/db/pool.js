import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function shouldUseSsl(connectionString) {
  if (!connectionString) return false;
  if (/sslmode=disable/i.test(connectionString)) return false;
  if (/sslmode=(require|verify-ca|verify-full)/i.test(connectionString)) return true;
  try {
    const { hostname } = new URL(connectionString);
    const isLocal =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === 'postgres';
    return !isLocal;
  } catch {
    return false;
  }
}

export function createPool(connectionString = config.databaseUrl) {
  const useSsl = shouldUseSsl(connectionString);
  return new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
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

export async function seedAdmin(db = pool) {
  if (!config.adminEmail || !config.adminPassword) return null;
  const passwordHash = await bcrypt.hash(config.adminPassword, 10);
  const result = await db.query(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO UPDATE SET role = 'admin'
     RETURNING id, email, name, role`,
    [config.adminEmail.toLowerCase(), 'Admin', passwordHash]
  );
  return result.rows[0];
}
