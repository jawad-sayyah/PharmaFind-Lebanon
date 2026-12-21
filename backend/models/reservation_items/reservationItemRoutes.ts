import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { reservationItemController } from './reservationItemController.ts';

const router = Router();

router.get(
  '/reservations/:id/items',
  requireAuth,
  asyncHandler(reservationItemController.listByReservation),
);

export default router;
