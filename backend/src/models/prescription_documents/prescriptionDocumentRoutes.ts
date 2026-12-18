import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { prescriptionSingleUpload } from '../../middleware/upload.ts';
import { validateBody } from '../../middleware/validate.ts';
import {
  prescriptionDocumentController,
  reviewPrescriptionSchema,
} from './prescriptionDocumentController.ts';

const router = Router();

router.post(
  '/prescriptions/upload',
  requireAuth,
  requireRole('CUSTOMER'),
  prescriptionSingleUpload,
  asyncHandler(prescriptionDocumentController.uploadReplacement),
);
router.get(
  '/prescriptions/:id/download',
  requireAuth,
  asyncHandler(prescriptionDocumentController.download),
);
router.post(
  '/prescriptions/:id/review',
  requireAuth,
  requireRole('PHARMACY_MANAGER'),
  validateBody(reviewPrescriptionSchema, 'Valid review status (APPROVED or REJECTED) is required'),
  asyncHandler(prescriptionDocumentController.review),
);

export default router;
