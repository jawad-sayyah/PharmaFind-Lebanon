import type { Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { setSessionCookie } from '../users/userController.ts';
import { adminService } from './adminService.ts';

export const adminBootstrapSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  password: z.string().min(8, 'Admin password must be at least 8 characters'),
});

export const toggleAccountStatusSchema = z.object({ isActive: z.boolean() });

export const adminController = {
  async adminStatus(_req: AuthRequest, res: Response): Promise<void> {
    const status = await adminService.getAdminStatus();
    res.json(status);
  },

  async adminBootstrap(req: AuthRequest, res: Response): Promise<void> {
    const result = await adminService.bootstrapAdmin(req.body);
    setSessionCookie(req, res, result.token);
    res.status(201).json(result);
  },

  async listUsers(_req: AuthRequest, res: Response): Promise<void> {
    const accounts = await adminService.listUsers();
    res.json(accounts);
  },

  async toggleAccountStatus(req: AuthRequest, res: Response): Promise<void> {
    const role = req.params['role'] ?? '';
    const id = parsePositiveIntId(req.params['id'], 'account ID');
    const account = await adminService.toggleAccountStatus(role, id, req.body.isActive);
    res.json({ account });
  },

  async listPharmacies(_req: AuthRequest, res: Response): Promise<void> {
    const pharmacies = await adminService.listAllPharmacies();
    res.json({ pharmacies });
  },

  async getReports(_req: AuthRequest, res: Response): Promise<void> {
    const reports = await adminService.getReports();
    res.json(reports);
  },
};
