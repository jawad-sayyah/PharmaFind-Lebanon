import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { validateBody } from '../../middleware/validate.ts';
import {
  addInventorySchema,
  pharmacyInventoryController,
  updateInventorySchema,
} from './pharmacyInventoryController.ts';

const router = Router();

router.get(
  '/inventory/pharmacy/:pharmacyId',
  optionalAuth,
  asyncHandler(pharmacyInventoryController.getPublicByPharmacy),
);

router.get(
  '/inventory',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  asyncHandler(pharmacyInventoryController.listManagerInventory),
);

router.post(
  '/inventory',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  validateBody(addInventorySchema, 'Invalid inventory item'),
  asyncHandler(pharmacyInventoryController.addItem),
);

router.put(
  '/inventory/:id',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  validateBody(updateInventorySchema, 'Invalid inventory update'),
  asyncHandler(pharmacyInventoryController.updateItem),
);

export default router;
