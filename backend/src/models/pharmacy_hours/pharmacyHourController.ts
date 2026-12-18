import type { Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { pharmacyHourService } from './pharmacyHourService.ts';

export const hoursArraySchema = z.object({
  hours: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        openTime: z.string().regex(/^\d{2}:\d{2}$/),
        closeTime: z.string().regex(/^\d{2}:\d{2}$/),
        isClosed: z.boolean(),
      }),
    )
    .min(1)
    .max(7),
});

export const pharmacyHourController = {
  async listByPharmacy(req: AuthRequest, res: Response): Promise<void> {
    const pharmacyId = parsePositiveIntId(req.params['id'], 'pharmacy ID');
    const hours = await pharmacyHourService.getHours(pharmacyId, req.actor);
    res.json({ hours });
  },

  async updateHours(req: AuthRequest, res: Response): Promise<void> {
    const pharmacyId = parsePositiveIntId(req.params['id'], 'pharmacy ID');
    const hours = await pharmacyHourService.updateHours(pharmacyId, req.actor!.id, req.body.hours);
    res.json({ hours });
  },
};
