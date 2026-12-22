import { pool, withTransaction } from '../../db/index.ts';
import { mapPrescriptionDocument } from '../../db/schema.ts';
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
    return withTransaction(async (client) => {
      const itemRes = await client.query<{
        requires_document: boolean;
        reservation_id: number;
        reservation_code: string;
        user_id: number;
        pharmacy_id: number;
        status: ReservationStatus;
        medicine_name: string;
      }>(
        `SELECT
           ri.requires_document,
           r.id AS reservation_id,
           r.reservation_code,
           r.user_id,
           r.pharmacy_id,
           r.status,
           m.brand_name AS medicine_name
         FROM reservation_items ri
         INNER JOIN reservations r ON ri.reservation_id = r.id
         INNER JOIN medicines m ON ri.medicine_id = m.id
         WHERE ri.id = $1
         LIMIT 1`,
        [params.reservationItemId],
      );

      const row = itemRes.rows[0];
      if (!row) return { status: 404 as const, error: 'Reservation item not found' };
      if (row.user_id !== params.customerId) {
        return { status: 403 as const, error: 'Access denied' };
      }
      if (isTerminalReservationStatus(row.status)) {
        return {
          status: 409 as const,
          error: 'Cannot upload documents for a closed reservation',
        };
      }
      if (!row.requires_document) {
        return { status: 400 as const, error: 'This medicine does not require a document' };
      }

      const currentDocs = await client.query<{ verification_status: string }>(
        `SELECT verification_status
         FROM prescription_documents
         WHERE reservation_item_id = $1 AND is_current = true`,
        [params.reservationItemId],
      );

      if (currentDocs.rows[0]?.verification_status === 'APPROVED') {
        return {
          status: 409 as const,
          error: 'Current prescription document is already approved',
        };
      }
      if (currentDocs.rows[0]?.verification_status === 'PENDING') {
        return {
          status: 409 as const,
          error: 'Current prescription document is still pending review',
        };
      }

      await client.query(
        'UPDATE prescription_documents SET is_current = false WHERE reservation_item_id = $1',
        [params.reservationItemId],
      );

      const inserted = await client.query(
        `INSERT INTO prescription_documents (
           reservation_item_id, user_id, stored_filename, original_filename,
           mime_type, file_size, verification_status, is_current
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', true)
         RETURNING *`,
        [
          params.reservationItemId,
          params.customerId,
          params.storedFilename,
          params.originalFilename,
          params.mimeType,
          params.fileSize,
        ],
      );

      const pharm = await client.query<{ manager_id: number }>(
        'SELECT manager_id FROM pharmacies WHERE id = $1 LIMIT 1',
        [row.pharmacy_id],
      );

      if (pharm.rows[0]) {
        await notificationRepository.insert(
          {
            recipientRole: 'PHARMACY_MANAGER',
            recipientId: pharm.rows[0].manager_id,
            type: 'PRESCRIPTION_REPLACED',
            title: 'Replacement Prescription Uploaded',
            message: `Customer uploaded a replacement document for ${row.medicine_name} (${row.reservation_code}).`,
            referenceType: 'RESERVATION',
            referenceId: row.reservation_id,
          },
          client,
        );
      }

      return { status: 201 as const, document: mapPrescriptionDocument(inserted.rows[0]) };
    });
  },

  async findDocumentWithAccessById(id: number) {
    const res = await pool.query(
      `SELECT
         pd.*,
         p.manager_id AS pharmacy_manager_id
       FROM prescription_documents pd
       INNER JOIN reservation_items ri ON pd.reservation_item_id = ri.id
       INNER JOIN reservations r ON ri.reservation_id = r.id
       INNER JOIN pharmacies p ON r.pharmacy_id = p.id
       WHERE pd.id = $1
       LIMIT 1`,
      [id],
    );
    if (!res.rows[0]) return null;
    return {
      doc: mapPrescriptionDocument(res.rows[0]),
      pharmacyManagerId: res.rows[0].pharmacy_manager_id as number,
    };
  },

  async reviewDocumentAtomic(params: {
    documentId: number;
    managerId: number;
    status: 'APPROVED' | 'REJECTED';
    reviewNotes: string | null;
  }) {
    return withTransaction(async (client) => {
      const res = await client.query(
        `SELECT
           pd.*,
           r.id AS reservation_id,
           r.reservation_code,
           r.user_id AS reservation_user_id,
           p.manager_id AS pharmacy_manager_id,
           p.name AS pharmacy_name,
           m.brand_name AS medicine_name
         FROM prescription_documents pd
         INNER JOIN reservation_items ri ON pd.reservation_item_id = ri.id
         INNER JOIN reservations r ON ri.reservation_id = r.id
         INNER JOIN pharmacies p ON r.pharmacy_id = p.id
         INNER JOIN medicines m ON ri.medicine_id = m.id
         WHERE pd.id = $1
         LIMIT 1`,
        [params.documentId],
      );

      const row = res.rows[0];
      if (!row) return { status: 404 as const, error: 'Prescription document not found' };
      if (row.pharmacy_manager_id !== params.managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }
      if (!row.is_current) {
        return { status: 409 as const, error: 'Cannot review a superseded document version' };
      }

      const updated = await client.query(
        `UPDATE prescription_documents
         SET
           verification_status = $1,
           review_notes = $2,
           reviewed_by = $3,
           reviewed_at = NOW()
         WHERE id = $4
         RETURNING *`,
        [params.status, params.reviewNotes, params.managerId, params.documentId],
      );

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: row.reservation_user_id as number,
          type: params.status === 'APPROVED' ? 'DOCUMENT_APPROVED' : 'DOCUMENT_REJECTED',
          title:
            params.status === 'APPROVED'
              ? 'Prescription Approved'
              : 'Prescription Rejected — Replacement Needed',
          message:
            params.status === 'APPROVED'
              ? `Your document for ${row.medicine_name} (${row.reservation_code}) was approved by ${row.pharmacy_name}.`
              : `Your document for ${row.medicine_name} (${row.reservation_code}) was rejected: ${params.reviewNotes}. You may upload a replacement.`,
          referenceType: 'RESERVATION',
          referenceId: row.reservation_id as number,
        },
        client,
      );

      return { status: 200 as const, document: mapPrescriptionDocument(updated.rows[0]) };
    });
  },
};
