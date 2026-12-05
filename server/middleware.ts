import type { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';
import { db } from './db.ts';
import { hashPassword, hashToken, verifySessionToken } from './auth.ts';
import type { UserRole } from '../src/types.ts';

export interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      authTokenHash?: string;
    }
  }
}

export function sanitizeText(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLen);
}

export function isValidSafeUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  if (!v) return true;
  if (v.startsWith('/') || v.startsWith('#') || v.startsWith('category:')) {
    return !v.toLowerCase().includes('javascript:');
  }
  try {
    const parsed = new URL(v);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function slugify(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `item-${Date.now()}`;
}

// Simple in-memory sliding window rate limiter
const rateBuckets = new Map<string, number[]>();

export function rateLimit(windowMs: number, maxHits: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.baseUrl}${req.path}:${ip}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxHits) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) {
    next();
    return;
  }

  const tokenHash = hashToken(rawToken);
  const revoked = db
    .prepare(`SELECT 1 FROM revoked_tokens WHERE token_hash = ? AND expires_at > datetime('now')`)
    .get(tokenHash);
  if (revoked) {
    next();
    return;
  }

  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.is_active, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
    )
    .get(tokenHash) as
    | {
        id: number;
        name: string;
        email: string;
        phone: string;
        role: UserRole;
        is_active: number;
        created_at: string;
      }
    | undefined;

  if (row && row.is_active === 1) {
    req.user = {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: row.role,
      is_active: row.is_active === 1,
      created_at: row.created_at,
    };
    req.authTokenHash = tokenHash;
    next();
    return;
  }

  const signed = verifySessionToken(rawToken);
  if (signed) {
    let userRow = db
      .prepare('SELECT id, name, email, phone, role, is_active, created_at FROM users WHERE id = ?')
      .get(signed.uid) as
      | {
          id: number;
          name: string;
          email: string;
          phone: string;
          role: UserRole;
          is_active: number;
          created_at: string;
        }
      | undefined;

    if (!userRow && signed.role === 'admin') {
      userRow = db
        .prepare(`SELECT id, name, email, phone, role, is_active, created_at FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1`)
        .get() as typeof userRow;

      if (!userRow) {
        const randomHash = hashPassword(crypto.randomBytes(32).toString('hex'));
        const info = db
          .prepare(
            `INSERT INTO users (name, email, phone, password_hash, role, is_active)
             VALUES (?, ?, ?, ?, 'admin', 1)`
          )
          .run(signed.name || 'Store Administrator', signed.email || 'admin@opay.local', signed.phone || '', randomHash);
        userRow = db
          .prepare('SELECT id, name, email, phone, role, is_active, created_at FROM users WHERE id = ?')
          .get(info.lastInsertRowid) as typeof userRow;
      }
    }

    if (userRow) {
      if (userRow.is_active === 1) {
        req.user = {
          id: userRow.id,
          name: userRow.name,
          email: userRow.email,
          phone: userRow.phone,
          role: userRow.role,
          is_active: true,
          created_at: userRow.created_at,
        };
        req.authTokenHash = tokenHash;
      }
    } else {
      req.user = {
        id: signed.uid,
        name: signed.name,
        email: signed.email,
        phone: signed.phone,
        role: signed.role,
        is_active: true,
        created_at: signed.created_at,
      };
      req.authTokenHash = tokenHash;
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Administrator privileges required.' });
    return;
  }
  next();
}
