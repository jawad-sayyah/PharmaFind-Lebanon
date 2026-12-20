import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { validateBody } from '../../middleware/validate.ts';
import {
  managerProfileSchema,
  pharmacyManagerController,
} from './pharmacyManagerController.ts';

const router = Router();

router.get(
  '/pharmacy-managers/profile',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  asyncHandler(pharmacyManagerController.getProfile),
);
router.put(
  '/pharmacy-managers/profile',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  validateBody(managerProfileSchema, 'Invalid manager profile'),
  asyncHandler(pharmacyManagerController.updateProfile),
);

export default router;
