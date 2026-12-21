import type { Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { reservationService } from './reservationService.ts';

const createReservationBodySchema = z.object({
  pharmacyId: z.number().int().positive(),
  customerNotes: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        inventoryId: z.number().int().positive(),
        quantity: z.number().int().positive().max(100),
      }),
    )
    .min(1, 'Select at least one medicine to reserve'),
});

export const reservationController = {
  async create(req: AuthRequest, res: Response): Promise<void> {
    let rawBody: unknown = req.body;
    if (typeof req.body?.payload === 'string') {
      try {
        rawBody = JSON.parse(req.body.payload);
      } catch {
        throw new AppError(400, 'Malformed reservation payload JSON');
      }
    }

    const parsed = createReservationBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(400, parsed.error.issues[0]?.message || 'Invalid reservation request');
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const reservation = await reservationService.createReservation(req.actor!.id, parsed.data, files);
    res.status(201).json({ reservation });
  },

  async list(req: AuthRequest, res: Response): Promise<void> {
    const statusFilter =
      typeof req.query['status'] === 'string' && req.query['status'] !== 'ALL'
        ? req.query['status']
        : null;
    const reservations = await reservationService.listReservations(req.actor!, statusFilter);
    res.json({ reservations });
  },

  async getById(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'reservation ID');
    const reservation = await reservationService.getReservationById(id, req.actor!);
    res.json({ reservation });
  },

  async cancel(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'reservation ID');
    const reservation = await reservationService.cancelReservation(id, req.actor!);
    res.json({ reservation });
  },

  async confirm(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'reservation ID');
    const reservation = await reservationService.confirmReservation(id, req.actor!.id);
    res.json({ reservation });
  },

  async reject(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'reservation ID');
    const reservation = await reservationService.rejectReservation(
      id,
      req.actor!.id,
      req.body?.reason,
    );
    res.json({ reservation });
  },

  async markReady(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'reservation ID');
    const reservation = await reservationService.markReadyForPickup(id, req.actor!.id);
    res.json({ reservation });
  },

  async confirmPickup(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'reservation ID');
    const reservation = await reservationService.confirmPickup(id, req.actor!.id);
    res.json({ reservation });
  },
};
