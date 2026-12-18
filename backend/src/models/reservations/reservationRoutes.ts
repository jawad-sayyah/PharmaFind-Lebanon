import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { reservationMultiUpload } from '../../middleware/upload.ts';
import { reservationController } from './reservationController.ts';

const router = Router();

router.post(
  '/reservations',
  requireAuth,
  requireRole('CUSTOMER'),
  reservationMultiUpload,
  asyncHandler(reservationController.create),
);
router.get('/reservations', requireAuth, asyncHandler(reservationController.list));
router.get('/reservations/:id', requireAuth, asyncHandler(reservationController.getById));
router.post(
  '/reservations/:id/cancel',
  requireAuth,
  requireRole('CUSTOMER', 'ADMIN'),
  asyncHandler(reservationController.cancel),
);
router.post(
  '/reservations/:id/confirm',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  asyncHandler(reservationController.confirm),
);
router.post(
  '/reservations/:id/reject',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  asyncHandler(reservationController.reject),
);
router.post(
  '/reservations/:id/ready',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  asyncHandler(reservationController.markReady),
);
router.post(
  '/reservations/:id/pickup',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  asyncHandler(reservationController.confirmPickup),
);

export default router;
