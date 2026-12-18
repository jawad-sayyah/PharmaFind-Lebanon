import fs from 'node:fs/promises';
import { validateUploadMetadata } from '../../domain/rules.ts';
import type { AuthenticatedActor } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { generateSafeStoredFilename } from '../../utils/crypto.ts';
import {
  ensurePrivateUploadDir,
  getMaxUploadBytes,
  resolvePrivateUploadPath,
} from '../../utils/storage.ts';
import { prescriptionDocumentRepository } from './prescriptionDocumentRepository.ts';

export const prescriptionDocumentService = {
  async uploadReplacement(
    customerId: number,
    reservationItemId: number,
    file: Express.Multer.File | undefined,
  ) {
    if (!Number.isInteger(reservationItemId) || reservationItemId <= 0) {
      throw new AppError(400, 'Valid reservationItemId is required');
    }
    if (!file) {
      throw new AppError(400, 'Prescription file is required');
    }

    const fileCheck = validateUploadMetadata(
      file.mimetype,
      file.originalname,
      file.size,
      getMaxUploadBytes(),
    );
    if (!fileCheck.ok) {
      throw new AppError(400, fileCheck.reason!);
    }

    ensurePrivateUploadDir();
    const storedFilename = generateSafeStoredFilename(fileCheck.ext!);
    const destPath = resolvePrivateUploadPath(storedFilename);
    await fs.writeFile(destPath, file.buffer);

    try {
      const outcome = await prescriptionDocumentRepository.uploadReplacementAtomic({
        reservationItemId,
        customerId,
        storedFilename,
        originalFilename: file.originalname.slice(0, 180),
        mimeType: file.mimetype,
        fileSize: file.size,
      });

      if (outcome.status !== 201) {
        await fs.unlink(destPath).catch(() => undefined);
        throw new AppError(outcome.status, outcome.error);
      }

      return {
        id: outcome.document.id,
        reservationItemId: outcome.document.reservationItemId,
        originalFilename: outcome.document.originalFilename,
        mimeType: outcome.document.mimeType,
        fileSize: outcome.document.fileSize,
        verificationStatus: outcome.document.verificationStatus,
        isCurrent: outcome.document.isCurrent,
        createdAt: outcome.document.createdAt,
      };
    } catch (err) {
      await fs.unlink(destPath).catch(() => undefined);
      throw err;
    }
  },

  async downloadDocument(id: number, actor: AuthenticatedActor) {
    const record = await prescriptionDocumentRepository.findDocumentWithAccessById(id);
    if (!record) throw new AppError(404, 'Document not found');

    const isCustomerOwner = actor.role === 'CUSTOMER' && record.doc.userId === actor.id;
    const isPharmacyOwner =
      actor.role === 'PHARMACY_MANAGER' && record.pharmacyManagerId === actor.id;
    const isAdmin = actor.role === 'ADMIN';

    if (!isCustomerOwner && !isPharmacyOwner && !isAdmin) {
      throw new AppError(403, 'You are not authorized to access this medical document');
    }

    const filePath = resolvePrivateUploadPath(record.doc.storedFilename);
    try {
      const data = await fs.readFile(filePath);
      return {
        data,
        mimeType: record.doc.mimeType,
        safeFilename: record.doc.originalFilename.replace(/["\r\n]/g, '_'),
      };
    } catch {
      throw new AppError(404, 'Prescription file could not be retrieved');
    }
  },

  async reviewDocument(
    id: number,
    managerId: number,
    input: { status: 'APPROVED' | 'REJECTED'; reviewNotes?: string },
  ) {
    if (
      input.status === 'REJECTED' &&
      (!input.reviewNotes || input.reviewNotes.trim().length < 3)
    ) {
      throw new AppError(400, 'Review notes are required when rejecting a document');
    }

    const outcome = await prescriptionDocumentRepository.reviewDocumentAtomic({
      documentId: id,
      managerId,
      status: input.status,
      reviewNotes: input.reviewNotes?.trim() || null,
    });

    if (outcome.status !== 200) {
      throw new AppError(outcome.status, outcome.error);
    }
    return outcome.document;
  },
};
