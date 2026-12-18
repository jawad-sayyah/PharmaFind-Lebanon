import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import type { UserRole } from '../domain/rules.ts';
import { adminRepository } from '../models/admins/adminRepository.ts';
import { pharmacyManagerRepository } from '../models/pharmacy_managers/pharmacyManagerRepository.ts';
import { userRepository } from '../models/users/userRepository.ts';
import { verifySessionJwt } from '../utils/crypto.ts';

export interface AuthenticatedActor {
  id: number;
  role: UserRole;
  email: string;
  fullName: string;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  actor?: AuthenticatedActor;
}

export const SESSION_COOKIE_NAME = 'pf_session';

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      result[k] = decodeURIComponent(v);
    }
  }
  return result;
}

export function extractRequestToken(req: Request): { token: string | null; fromCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) return { token, fromCookie: false };
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], fromCookie: true };
  }
  return { token: null, fromCookie: false };
}

export async function resolveActorByRoleAndId(
  role: UserRole,
  id: number,
): Promise<AuthenticatedActor | null> {
  if (role === 'CUSTOMER') {
    const u = await userRepository.findById(id);
    if (!u) return null;
    return { id: u.id, role: 'CUSTOMER', email: u.email, fullName: u.fullName, isActive: u.isActive };
  }
  if (role === 'PHARMACY_MANAGER') {
    const m = await pharmacyManagerRepository.findById(id);
    if (!m) return null;
    return {
      id: m.id,
      role: 'PHARMACY_MANAGER',
      email: m.email,
      fullName: m.fullName,
      isActive: m.isActive,
    };
  }
  const a = await adminRepository.findById(id);
  if (!a) return null;
  return { id: a.id, role: 'ADMIN', email: a.email, fullName: a.fullName, isActive: a.isActive };
}

async function resolveOrSyncFirebaseActor(idToken: string): Promise<AuthenticatedActor | null> {
  const decoded = await adminAuth.verifyIdToken(idToken);
  const email = (decoded.email ?? '').trim().toLowerCase();
  const uid = decoded.uid;
  const displayName = decoded.name?.trim() || email.split('@')[0] || 'PharmaFind User';
  if (!email) return null;

  const adminMatch = await adminRepository.findByEmail(email);
  if (adminMatch) {
    if (!adminMatch.firebaseUid) {
      await adminRepository.linkFirebaseUid(adminMatch.id, uid);
    }
    return {
      id: adminMatch.id,
      role: 'ADMIN',
      email: adminMatch.email,
      fullName: adminMatch.fullName,
      isActive: adminMatch.isActive,
    };
  }

  const configuredAdminEmail = process.env['ADMIN_EMAIL']?.trim().toLowerCase();
  if (configuredAdminEmail && configuredAdminEmail === email) {
    const a = await adminRepository.upsertByEmail(email, uid, displayName);
    return { id: a.id, role: 'ADMIN', email: a.email, fullName: a.fullName, isActive: a.isActive };
  }

  const mgrMatch = await pharmacyManagerRepository.findByEmail(email);
  if (mgrMatch) {
    if (!mgrMatch.firebaseUid) {
      await pharmacyManagerRepository.linkFirebaseUid(mgrMatch.id, uid);
    }
    return {
      id: mgrMatch.id,
      role: 'PHARMACY_MANAGER',
      email: mgrMatch.email,
      fullName: mgrMatch.fullName,
      isActive: mgrMatch.isActive,
    };
  }

  const existingCustomer = await userRepository.findByEmailOrFirebaseUid(email, uid);
  if (existingCustomer) {
    if (!existingCustomer.firebaseUid) {
      await userRepository.linkFirebaseUid(existingCustomer.id, uid);
    }
    return {
      id: existingCustomer.id,
      role: 'CUSTOMER',
      email: existingCustomer.email,
      fullName: existingCustomer.fullName,
      isActive: existingCustomer.isActive,
    };
  }

  const created = await userRepository.create({
    firebaseUid: uid,
    email,
    fullName: displayName,
  });
  return {
    id: created.id,
    role: 'CUSTOMER',
    email: created.email,
    fullName: created.fullName,
    isActive: created.isActive,
  };
}

function verifyCookieOrigin(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return Boolean(req.headers['x-requested-with']);
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { token, fromCookie } = extractRequestToken(req);
    if (!token) {
      next();
      return;
    }
    if (fromCookie && !verifyCookieOrigin(req)) {
      next();
      return;
    }
    const jwtPayload = verifySessionJwt(token);
    if (jwtPayload) {
      const actor = await resolveActorByRoleAndId(jwtPayload.role, jwtPayload.sub);
      if (actor && actor.isActive) {
        req.actor = actor;
      }
      next();
      return;
    }
    const fbActor = await resolveOrSyncFirebaseActor(token);
    if (fbActor && fbActor.isActive) {
      req.actor = fbActor;
    }
    next();
  } catch {
    next();
  }
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { token, fromCookie } = extractRequestToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (fromCookie && !verifyCookieOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }

    const jwtPayload = verifySessionJwt(token);
    let actor: AuthenticatedActor | null = null;
    if (jwtPayload) {
      actor = await resolveActorByRoleAndId(jwtPayload.role, jwtPayload.sub);
    } else {
      actor = await resolveOrSyncFirebaseActor(token);
    }

    if (!actor) {
      res.status(401).json({ error: 'Invalid or expired authentication session' });
      return;
    }
    if (!actor.isActive) {
      res.status(403).json({ error: 'This account has been deactivated. Contact an administrator.' });
      return;
    }
    req.actor = actor;
    next();
  } catch (err) {
    console.error('Authentication error:', err);
    res.status(401).json({ error: 'Unauthorized' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.actor) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.actor.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
}
