import type { Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { pharmacyManagerService } from './pharmacyManagerService.ts';

export const managerProfileSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30),
  licenseNumber: z.string().min(3).max(60),
});

export const pharmacyManagerController = {
  async getProfile(req: AuthRequest, res: Response): Promise<void> {
    const profile = await pharmacyManagerService.getProfile(req.actor!.id);
    res.json(profile);
  },

  async updateProfile(req: AuthRequest, res: Response): Promise<void> {
    const updated = await pharmacyManagerService.updateProfile(req.actor!.id, req.body);
    res.json(updated);
  },
};
