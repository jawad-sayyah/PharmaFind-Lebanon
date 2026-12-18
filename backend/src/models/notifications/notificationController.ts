import type { Response } from 'express';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { notificationService } from './notificationService.ts';

export const notificationController = {
  async list(req: AuthRequest, res: Response): Promise<void> {
    const result = await notificationService.listForActor(req.actor!.role, req.actor!.id);
    res.json(result);
  },

  async markRead(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'notification ID');
    const notification = await notificationService.markRead(id, req.actor!.role, req.actor!.id);
    res.json({ notification });
  },

  async markAllRead(req: AuthRequest, res: Response): Promise<void> {
    await notificationService.markAllRead(req.actor!.role, req.actor!.id);
    res.json({ ok: true });
  },
};
