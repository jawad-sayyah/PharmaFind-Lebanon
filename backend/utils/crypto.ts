import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { UserRole } from '../domain/rules.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const DEFAULT_JWT_EXPIRES_IN = '12h';
const DEFAULT_JWT_EXPIRES_IN_MS = 12 * 60 * 60 * 1000;

const DURATION_UNIT_MS: Record<string, number> = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

function getJwtSecret(): string {
  const configured = process.env['JWT_SECRET']?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_SECRET;
}

export function parseDurationToMs(rawValue: string | undefined): number | null {
  const trimmed = rawValue?.trim();
  if (!trimmed) return null;

  const match = /^(\d+)([smhd])?$/i.exec(trimmed);
  if (!match) return null;

  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const unit = (match[2] ?? 's').toLowerCase();
  const ms = amount * DURATION_UNIT_MS[unit];
  return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
}

export function getJwtExpiresIn(): string {
  const raw = process.env['JWT_EXPIRES_IN']?.trim();
  return raw && parseDurationToMs(raw) !== null ? raw : DEFAULT_JWT_EXPIRES_IN;
}

export function getJwtExpiresInMs(): number {
  return parseDurationToMs(process.env['JWT_EXPIRES_IN']) ?? DEFAULT_JWT_EXPIRES_IN_MS;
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
  const expiresInSeconds = Math.max(1, Math.floor(getJwtExpiresInMs() / 1000));
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: expiresInSeconds,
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
