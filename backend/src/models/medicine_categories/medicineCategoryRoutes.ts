import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { validateBody } from '../../middleware/validate.ts';
import {
  categorySchema,
  categoryUpdateSchema,
  medicineCategoryController,
} from './medicineCategoryController.ts';

const router = Router();

router.get(
  '/medicine-categories',
  optionalAuth,
  asyncHandler(medicineCategoryController.list),
);
router.post(
  '/medicine-categories',
  requireAuth,
  requireRole('ADMIN'),
  validateBody(categorySchema, 'Invalid category'),
  asyncHandler(medicineCategoryController.create),
);
router.put(
  '/medicine-categories/:id',
  requireAuth,
  requireRole('ADMIN'),
  validateBody(categoryUpdateSchema, 'Invalid category payload'),
  asyncHandler(medicineCategoryController.update),
);

export default router;
