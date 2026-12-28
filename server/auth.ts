import crypto from 'crypto';

export type AuthUserRole = 'customer' | 'admin';

const SCRYPT_KEYLEN = 64;
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getSessionSigningKey(): Buffer {
  const secretSource =
    (process.env.SESSION_SECRET || '').trim() ||
    (process.env.ADMIN_PASSCODE || '').trim() ||
    'opay-session-signing-default-v1';
  return crypto.createHash('sha256').update(secretSource).digest();
}

export interface SignedSessionPayload {
  uid: number;
  name: string;
  email: string;
  phone: string;
  role: AuthUserRole;
  created_at: string;
  exp: number;
  jti: string;
}

export function signSessionToken(user: {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: AuthUserRole;
  created_at: string;
}): string {
  const payload: SignedSessionPayload = {
    uid: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    created_at: user.created_at || new Date().toISOString(),
    exp: Date.now() + TOKEN_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(encodedPayload)
    .digest('base64url');
  return `opay1.${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): SignedSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'opay1') {
    return null;
  }
  const [, encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) {
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(encodedPayload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SignedSessionPayload;
    if (
      !parsed ||
      typeof parsed.uid !== 'number' ||
      (parsed.role !== 'admin' && parsed.role !== 'customer') ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verifyAdminPasscode(candidate: string): boolean {
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (!envPasscode) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(envPasscode);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `OPY-${y}${m}${d}-${suffix}`;
}
