import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { UserRole } from '../domain/rules.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  const configured = process.env['JWT_SECRET'];
  return configured && configured.trim().length >= 16 ? configured : EPHEMERAL_FALLBACK_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface JwtSessionPayload {
  sub: number;
  role: UserRole;
  email: string;
}

export function signSessionJwt(payload: JwtSessionPayload): string {
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: '12h',
  });
}

export function verifySessionJwt(token: string): JwtSessionPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    if (
      typeof decoded === 'object' &&
      decoded !== null &&
      typeof decoded['sub'] === 'number' &&
      typeof decoded['role'] === 'string' &&
      typeof decoded['email'] === 'string'
    ) {
      return {
        sub: decoded['sub'],
        role: decoded['role'] as UserRole,
        email: decoded['email'],
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function generateReservationCode(): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `PF-${ts}-${rand}`;
}

export function generateSafeStoredFilename(ext: string): string {
  return `rx_${crypto.randomUUID()}${ext}`;
}
