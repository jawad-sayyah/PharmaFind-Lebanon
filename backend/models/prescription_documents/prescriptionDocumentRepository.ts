import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  medicines,
  pharmacies,
  prescriptionDocuments,
  reservationItems,
  reservations,
} from '../../db/schema.ts';
import { isTerminalReservationStatus, type ReservationStatus } from '../../domain/rules.ts';
import { notificationRepository } from '../notifications/notificationRepository.ts';

export const prescriptionDocumentRepository = {
  async uploadReplacementAtomic(params: {
    reservationItemId: number;
    customerId: number;
    storedFilename: string;
    originalFilename: string;
    mimeType: string;
    fileSize: number;
  }) {
    return db.transaction(async (tx) => {
      const itemRows = await tx
        .select({
          item: reservationItems,
          reservation: reservations,
          medicineName: medicines.brandName,
        })
        .from(reservationItems)
        .innerJoin(reservations, eq(reservationItems.reservationId, reservations.id))
        .innerJoin(medicines, eq(reservationItems.medicineId, medicines.id))
        .where(eq(reservationItems.id, params.reservationItemId))
        .limit(1);

      const row = itemRows[0];
      if (!row) return { status: 404 as const, error: 'Reservation item not found' };
      if (row.reservation.userId !== params.customerId) {
        return { status: 403 as const, error: 'Access denied' };
      }
      if (isTerminalReservationStatus(row.reservation.status as ReservationStatus)) {
        return {
          status: 409 as const,
          error: 'Cannot upload documents for a closed reservation',
        };
      }
      if (!row.item.requiresDocument) {
        return { status: 400 as const, error: 'This medicine does not require a document' };
      }

      const currentDocs = await tx
        .select()
        .from(prescriptionDocuments)
        .where(
          and(
            eq(prescriptionDocuments.reservationItemId, params.reservationItemId),
            eq(prescriptionDocuments.isCurrent, true),
          ),
        );

      if (currentDocs[0] && currentDocs[0].verificationStatus === 'APPROVED') {
        return {
          status: 409 as const,
          error: 'Current prescription document is already approved',
        };
      }
      if (currentDocs[0] && currentDocs[0].verificationStatus === 'PENDING') {
        return {
          status: 409 as const,
          error: 'Current prescription document is still pending review',
        };
      }

      await tx
        .update(prescriptionDocuments)
        .set({ isCurrent: false })
        .where(eq(prescriptionDocuments.reservationItemId, params.reservationItemId));

      const inserted = await tx
        .insert(prescriptionDocuments)
        .values({
          reservationItemId: params.reservationItemId,
          userId: params.customerId,
          storedFilename: params.storedFilename,
          originalFilename: params.originalFilename,
          mimeType: params.mimeType,
          fileSize: params.fileSize,
          verificationStatus: 'PENDING',
          isCurrent: true,
        })
        .returning();

      const pharm = await tx
        .select({ managerId: pharmacies.managerId })
        .from(pharmacies)
        .where(eq(pharmacies.id, row.reservation.pharmacyId))
        .limit(1);

      if (pharm[0]) {
        await notificationRepository.insert(
          {
            recipientRole: 'PHARMACY_MANAGER',
            recipientId: pharm[0].managerId,
            type: 'PRESCRIPTION_REPLACED',
            title: 'Replacement Prescription Uploaded',
            message: `Customer uploaded a replacement document for ${row.medicineName} (${row.reservation.reservationCode}).`,
            referenceType: 'RESERVATION',
            referenceId: row.reservation.id,
          },
          tx,
        );
      }

      return { status: 201 as const, document: inserted[0] };
    });
  },

  async findDocumentWithAccessById(id: number) {
    const rows = await db
      .select({
        doc: prescriptionDocuments,
        pharmacyManagerId: pharmacies.managerId,
      })
      .from(prescriptionDocuments)
      .innerJoin(
        reservationItems,
        eq(prescriptionDocuments.reservationItemId, reservationItems.id),
      )
      .innerJoin(reservations, eq(reservationItems.reservationId, reservations.id))
      .innerJoin(pharmacies, eq(reservations.pharmacyId, pharmacies.id))
      .where(eq(prescriptionDocuments.id, id))
      .limit(1);
    return rows[0] ?? null;
  },

  async reviewDocumentAtomic(params: {
    documentId: number;
    managerId: number;
    status: 'APPROVED' | 'REJECTED';
    reviewNotes: string | null;
  }) {
    return db.transaction(async (tx) => {
      const rows = await tx
        .select({
          doc: prescriptionDocuments,
          reservation: reservations,
          pharmacy: pharmacies,
          medicineName: medicines.brandName,
        })
        .from(prescriptionDocuments)
        .innerJoin(
          reservationItems,
          eq(prescriptionDocuments.reservationItemId, reservationItems.id),
        )
        .innerJoin(reservations, eq(reservationItems.reservationId, reservations.id))
        .innerJoin(pharmacies, eq(reservations.pharmacyId, pharmacies.id))
        .innerJoin(medicines, eq(reservationItems.medicineId, medicines.id))
        .where(eq(prescriptionDocuments.id, params.documentId))
        .limit(1);

      const row = rows[0];
      if (!row) return { status: 404 as const, error: 'Prescription document not found' };
      if (row.pharmacy.managerId !== params.managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }
      if (!row.doc.isCurrent) {
        return { status: 409 as const, error: 'Cannot review a superseded document version' };
      }

      const updated = await tx
        .update(prescriptionDocuments)
        .set({
          verificationStatus: params.status,
          reviewNotes: params.reviewNotes,
          reviewedBy: params.managerId,
          reviewedAt: new Date(),
        })
        .where(eq(prescriptionDocuments.id, params.documentId))
        .returning();

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: row.reservation.userId,
          type: params.status === 'APPROVED' ? 'DOCUMENT_APPROVED' : 'DOCUMENT_REJECTED',
          title:
            params.status === 'APPROVED'
              ? 'Prescription Approved'
              : 'Prescription Rejected — Replacement Needed',
          message:
            params.status === 'APPROVED'
              ? `Your document for ${row.medicineName} (${row.reservation.reservationCode}) was approved by ${row.pharmacy.name}.`
              : `Your document for ${row.medicineName} (${row.reservation.reservationCode}) was rejected: ${params.reviewNotes}. You may upload a replacement.`,
          referenceType: 'RESERVATION',
          referenceId: row.reservation.id,
        },
        tx,
      );

      return { status: 200 as const, document: updated[0] };
    });
  },
};
