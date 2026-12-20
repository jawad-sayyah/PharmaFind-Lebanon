import type { Response } from 'express';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { reservationItemService } from './reservationItemService.ts';

export const reservationItemController = {
  async listByReservation(req: AuthRequest, res: Response): Promise<void> {
    const reservationId = parsePositiveIntId(req.params['id'], 'reservation ID');
    const items = await reservationItemService.listByReservation(reservationId, req.actor!);
    res.json({ items });
  },
};
