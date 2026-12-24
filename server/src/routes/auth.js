import express from 'express';
import bcrypt from 'bcryptjs';
import { requireAuth, signToken } from '../middleware/auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  };
}

export function createAuthRouter({ db }) {
  const router = express.Router();

  router.post('/signup', async (req, res) => {
    try {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!EMAIL_RE.test(rawEmail)) {
        return res.status(400).json({ error: 'Valid email is required' });
      }
      if (rawName.length < 1 || rawName.length > 80) {
        return res.status(400).json({ error: 'Name must be between 1 and 80 characters' });
      }
      if (password.length < 6 || password.length > 128) {
        return res.status(400).json({ error: 'Password must be between 6 and 128 characters' });
      }

      const passwordHash = await bcrypt.hash(password, 10);

      // Always enforce role = 'fan', ignoring any role provided in req.body
      const result = await db.query(
        `INSERT INTO users (email, name, password_hash, role)
         VALUES ($1, $2, $3, 'fan')
         RETURNING id, email, name, role`,
        [rawEmail, rawName, passwordHash]
      );

      const user = sanitizeUser(result.rows[0]);
      const token = signToken(user);
      return res.status(201).json({ token, user });
    } catch (err) {
      if (err?.code === '23505') {
        return res.status(409).json({ error: 'Email already registered' });
      }
      console.error('Signup error:', err);
      return res.status(500).json({ error: 'Failed to create account' });
    }
  });

  router.post('/login', async (req, res) => {
    try {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!rawEmail || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      const result = await db.query(
        'SELECT id, email, name, password_hash, role FROM users WHERE email = $1',
        [rawEmail]
      );

      if (result.rowCount === 0) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const row = result.rows[0];
      const valid = await bcrypt.compare(password, row.password_hash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const user = sanitizeUser(row);
      const token = signToken(user);
      return res.status(200).json({ token, user });
    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ error: 'Login failed' });
    }
  });

  router.get('/me', requireAuth, async (req, res) => {
    try {
      const result = await db.query(
        'SELECT id, email, name, role FROM users WHERE id = $1',
        [req.user.id]
      );
      if (result.rowCount === 0) {
        return res.status(401).json({ error: 'User no longer exists' });
      }
      return res.json({ user: sanitizeUser(result.rows[0]) });
    } catch (err) {
      console.error('Me error:', err);
      return res.status(500).json({ error: 'Failed to fetch user' });
    }
  });

  return router;
}
