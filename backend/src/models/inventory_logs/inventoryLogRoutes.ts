import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { inventoryLogController } from './inventoryLogController.ts';

const router = Router();

router.get(
  '/inventory/:id/logs',
  requireAuth,
  requireRole('PHARMACY_MANAGER', 'ADMIN'),
  asyncHandler(inventoryLogController.getItemLogs),
);

router.get(
  '/inventory-logs',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  asyncHandler(inventoryLogController.getPharmacyLogs),
);

export default router;
