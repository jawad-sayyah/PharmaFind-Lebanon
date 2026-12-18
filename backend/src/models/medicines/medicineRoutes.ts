import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { validateBody } from '../../middleware/validate.ts';
import {
  medicineController,
  medicineSchema,
  medicineUpdateSchema,
} from './medicineController.ts';

const router = Router();

router.get('/medicines', optionalAuth, asyncHandler(medicineController.list));
router.get('/medicines/:id', optionalAuth, asyncHandler(medicineController.getById));
router.post(
  '/medicines',
  requireAuth,
  requireRole('ADMIN'),
  validateBody(medicineSchema, 'Invalid medicine payload'),
  asyncHandler(medicineController.create),
);
router.put(
  '/medicines/:id',
  requireAuth,
  requireRole('ADMIN'),
  validateBody(medicineUpdateSchema, 'Invalid update payload'),
  asyncHandler(medicineController.update),
);

export default router;
