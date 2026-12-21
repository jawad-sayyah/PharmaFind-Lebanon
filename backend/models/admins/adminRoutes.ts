import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { validateBody } from '../../middleware/validate.ts';
import {
  adminBootstrapSchema,
  adminController,
  toggleAccountStatusSchema,
} from './adminController.ts';

const router = Router();

router.get('/auth/admin-status', asyncHandler(adminController.adminStatus));
router.post(
  '/auth/admin-bootstrap',
  validateBody(adminBootstrapSchema, 'Invalid admin details'),
  asyncHandler(adminController.adminBootstrap),
);

router.use('/admin', requireAuth, requireRole('ADMIN'));

router.get('/admin/users', asyncHandler(adminController.listUsers));
router.patch(
  '/admin/accounts/:role/:id/status',
  validateBody(toggleAccountStatusSchema, 'Invalid status update request'),
  asyncHandler(adminController.toggleAccountStatus),
);
router.get('/admin/pharmacies', asyncHandler(adminController.listPharmacies));
router.get('/admin/reports', asyncHandler(adminController.getReports));

export default router;
