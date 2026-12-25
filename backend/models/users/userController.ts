import type { Response } from 'express';
import { z } from 'zod';
import { SESSION_COOKIE_NAME, type AuthRequest } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  pharmacyManagerService,
  registerManagerSchema,
} from '../pharmacy_managers/pharmacyManagerService.ts';
import { getJwtExpiresInMs } from '../../utils/crypto.ts';
import { userService } from './userService.ts';

export function setSessionCookie(req: AuthRequest, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    maxAge: getJwtExpiresInMs(),
    path: '/',
  });
}

export const registerCustomerSchema = z.object({
  role: z.literal('CUSTOMER').default('CUSTOMER'),
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30).optional(),
  address: z.string().max(250).optional(),
  city: z.string().max(80).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const customerProfileSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().max(30).nullable().optional(),
  address: z.string().max(250).nullable().optional(),
  city: z.string().max(80).nullable().optional(),
});

export const userController = {
  async register(req: AuthRequest, res: Response): Promise<void> {
    const rawRole = req.body?.role;
    if (rawRole === 'ADMIN') {
      throw new AppError(403, 'Administrator accounts cannot be self-registered');
    }
    if (rawRole !== undefined && rawRole !== 'CUSTOMER' && rawRole !== 'PHARMACY_MANAGER') {
      throw new AppError(400, 'Unsupported account role');
    }

    const requestedRole = rawRole === 'PHARMACY_MANAGER' ? 'PHARMACY_MANAGER' : 'CUSTOMER';
    if (requestedRole === 'CUSTOMER') {
      const parsed = registerCustomerSchema.safeParse({ ...req.body, role: 'CUSTOMER' });
      if (!parsed.success) {
        throw new AppError(400, parsed.error.issues[0]?.message || 'Invalid registration data');
      }
      const result = await userService.registerCustomer(parsed.data);
      setSessionCookie(req, res, result.token);
      res.status(201).json(result);
      return;
    }

    const parsed = registerManagerSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, parsed.error.issues[0]?.message || 'Invalid registration data');
    }
    const result = await pharmacyManagerService.registerManager(parsed.data);
    setSessionCookie(req, res, result.token);
    res.status(201).json(result);
  },

  async login(req: AuthRequest, res: Response): Promise<void> {
    const result = await userService.login(req.body);
    setSessionCookie(req, res, result.token);
    res.json(result);
  },

  async logout(req: AuthRequest, res: Response): Promise<void> {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
      partitioned: isHttps,
      path: '/',
    });
    res.json({ ok: true });
  },

  async session(req: AuthRequest, res: Response): Promise<void> {
    if (!req.actor) {
      res.json({ user: null });
      return;
    }
    const profile = await userService.hydrateActorProfile(req.actor);
    res.json({ user: profile });
  },

  async me(req: AuthRequest, res: Response): Promise<void> {
    const profile = await userService.hydrateActorProfile(req.actor!);
    res.json({ user: profile });
  },

  async getProfile(req: AuthRequest, res: Response): Promise<void> {
    const profile = await userService.getProfile(req.actor!.id);
    res.json(profile);
  },

  async updateProfile(req: AuthRequest, res: Response): Promise<void> {
    const updated = await userService.updateProfile(req.actor!.id, req.body);
    res.json(updated);
  },
};
