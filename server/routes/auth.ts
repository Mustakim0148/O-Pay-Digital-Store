import { Router } from 'express';
import crypto from 'crypto';
import { db } from '../db.ts';
import {
  hashPassword,
  hashToken,
  signSessionToken,
  verifyAdminPasscode,
  verifyPassword,
} from '../auth.ts';
import { rateLimit, requireAuth, sanitizeText } from '../middleware.ts';
import type { UserRole } from '../../src/types.ts';

export const authRouter = Router();

function createSession(user: {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  created_at: string;
}): string {
  const rawToken = signSessionToken(user);
  const tokenHash = hashToken(rawToken);
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES (?, ?, datetime('now', '+7 days'))`
  ).run(tokenHash, user.id);
  return rawToken;
}

function serializeUser(row: {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    is_active: row.is_active === 1,
    created_at: row.created_at,
  };
}

authRouter.post('/register', rateLimit(15 * 60 * 1000, 20), (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const phone = sanitizeText(req.body?.phone, 30);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || name.length < 2) {
    res.status(400).json({ error: 'Please provide your full name (at least 2 characters).' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const info = db
    .prepare(
      `INSERT INTO users (name, email, phone, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, 'customer', 1)`
    )
    .run(name, email, phone, passwordHash);

  const userId = info.lastInsertRowid as number;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
  const token = createSession(user);

  res.status(201).json({
    token,
    user: serializeUser(user),
  });
});

authRouter.post('/login', rateLimit(15 * 60 * 1000, 30), (req, res) => {
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (user.is_active !== 1) {
    res.status(403).json({ error: 'This account has been suspended. Contact support for assistance.' });
    return;
  }

  const token = createSession(user);
  res.json({
    token,
    user: serializeUser(user),
  });
});

authRouter.post('/logout', requireAuth, (req, res) => {
  if (req.authTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.authTokenHash);
    db.prepare(
      `INSERT OR IGNORE INTO revoked_tokens (token_hash, expires_at)
       VALUES (?, datetime('now', '+7 days'))`
    ).run(req.authTokenHash);
  }
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.patch('/profile', requireAuth, (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const phone = sanitizeText(req.body?.phone, 30);

  if (!name || name.length < 2) {
    res.status(400).json({ error: 'Name must be at least 2 characters.' });
    return;
  }

  db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(name, phone, req.user!.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as any;
  res.json({ user: serializeUser(updated) });
});

authRouter.post('/change-password', requireAuth, (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'Current password and a new password (8+ chars) are required.' });
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as any;
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const nextHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, req.user!.id);
  if (req.authTokenHash) {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(req.user!.id, req.authTokenHash);
  }
  res.json({ ok: true });
});

// Admin passcode endpoints
authRouter.get('/admin-status', (_req, res) => {
  const adminRow = db.prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'admin'`).get() as { count: number };
  const hashRow = db
    .prepare(`SELECT value FROM site_settings WHERE key = 'admin_passcode_hash'`)
    .get() as { value: string } | undefined;
  const envConfigured = Boolean((process.env.ADMIN_PASSCODE || '').trim()) || Boolean(hashRow?.value);
  res.json({
    claimed: adminRow.count > 0,
    envConfigured,
  });
});

authRouter.post('/admin-passcode', rateLimit(15 * 60 * 1000, 20), (req, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const hashRow = db
    .prepare(`SELECT value FROM site_settings WHERE key = 'admin_passcode_hash'`)
    .get() as { value: string } | undefined;

  const isValid = hashRow?.value
    ? verifyPassword(passcode, hashRow.value)
    : verifyAdminPasscode(passcode);

  if (!isValid) {
    res.status(401).json({ error: 'Incorrect admin password.' });
    return;
  }

  let adminUser = db.prepare(`SELECT * FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1`).get() as any;
  if (!adminUser) {
    const randomHash = hashPassword(crypto.randomBytes(32).toString('hex'));
    const info = db
      .prepare(
        `INSERT INTO users (name, email, phone, password_hash, role, is_active)
         VALUES ('Store Administrator', 'admin@opay.local', '', ?, 'admin', 1)`
      )
      .run(randomHash);
    adminUser = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid) as any;
  }

  const token = createSession(adminUser);
  res.json({ token, user: serializeUser(adminUser) });
});
