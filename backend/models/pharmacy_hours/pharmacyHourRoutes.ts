import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { validateBody } from '../../middleware/validate.ts';
import { hoursArraySchema, pharmacyHourController } from './pharmacyHourController.ts';

const router = Router();

router.get('/pharmacies/:id/hours', optionalAuth, asyncHandler(pharmacyHourController.listByPharmacy));
router.put(
  '/pharmacies/:id/hours',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  validateBody(hoursArraySchema, 'Invalid working hours'),
  asyncHandler(pharmacyHourController.updateHours),
);

export default router;
