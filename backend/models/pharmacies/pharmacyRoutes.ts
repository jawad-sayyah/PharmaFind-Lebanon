import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { validateBody } from '../../middleware/validate.ts';
import {
  createPharmacySchema,
  pharmacyController,
  updatePharmacySchema,
} from './pharmacyController.ts';

const router = Router();

router.get('/pharmacies', optionalAuth, asyncHandler(pharmacyController.list));
router.get('/pharmacies/:id', optionalAuth, asyncHandler(pharmacyController.getById));

router.post(
  '/pharmacies',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  validateBody(createPharmacySchema, 'Invalid pharmacy details'),
  asyncHandler(pharmacyController.create),
);

router.put(
  '/pharmacies/:id',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  validateBody(updatePharmacySchema, 'Invalid pharmacy update'),
  asyncHandler(pharmacyController.update),
);

router.post(
  '/pharmacies/:id/approve',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(pharmacyController.approve),
);

router.post(
  '/pharmacies/:id/reject',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(pharmacyController.reject),
);

router.post(
  '/pharmacies/:id/suspend',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(pharmacyController.suspend),
);

export default router;
