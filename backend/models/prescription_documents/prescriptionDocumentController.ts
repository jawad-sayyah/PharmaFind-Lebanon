import type { Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { prescriptionDocumentService } from './prescriptionDocumentService.ts';

export const reviewPrescriptionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().max(400).optional(),
});

export const prescriptionDocumentController = {
  async uploadReplacement(req: AuthRequest, res: Response): Promise<void> {
    const reservationItemId = Number(req.body?.reservationItemId);
    const document = await prescriptionDocumentService.uploadReplacement(
      req.actor!.id,
      reservationItemId,
      req.file,
    );
    res.status(201).json({ document });
  },

  async download(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'document ID');
    const result = await prescriptionDocumentService.downloadDocument(id, req.actor!);
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${result.safeFilename}"`);
    res.send(result.data);
  },

  async review(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'document ID');
    const document = await prescriptionDocumentService.reviewDocument(id, req.actor!.id, req.body);
    res.json({ document });
  },
};
