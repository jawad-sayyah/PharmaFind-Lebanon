import fs from 'node:fs/promises';
import { pool, withTransaction } from '../../db/index.ts';
import {
  type ReservationRow,
  mapPharmacy,
  mapReservation,
  mapReservationItem,
} from '../../db/schema.ts';
import {
  canConfirmReservationWithDocuments,
  canReserveQuantity,
  canTransitionReservation,
  type ReservationStatus,
  type UserRole,
  type VerificationStatus,
  validateUploadMetadata,
} from '../../domain/rules.ts';
import { generateReservationCode, generateSafeStoredFilename } from '../../utils/crypto.ts';
import { resolvePrivateUploadPath } from '../../utils/storage.ts';
import { notificationRepository } from '../notifications/notificationRepository.ts';

export interface CreateReservationTxParams {
  customerId: number;
  pharmacyId: number;
  customerNotes: string | null;
  sortedInventoryIds: number[];
  qtyByInventory: Map<number, number>;
  fileByInventoryId: Map<number, Express.Multer.File>;
  maxBytes: number;
  expiryMinutes: number;
  writtenFilesOut: string[];
}

export const reservationRepository = {
  async createReservationAtomic(params: CreateReservationTxParams) {
    return withTransaction(async (client) => {
      const pharmRes = await client.query(
        'SELECT * FROM pharmacies WHERE id = $1 LIMIT 1',
        [params.pharmacyId],
      );
      const pharmacy = pharmRes.rows[0] ? mapPharmacy(pharmRes.rows[0]) : null;
      if (!pharmacy || pharmacy.approvalStatus !== 'APPROVED' || !pharmacy.isActive) {
        return {
          status: 400 as const,
          error: 'Selected pharmacy is not currently approved for reservations',
        };
      }

      const lockedRows: Array<{
        invId: number;
        pharmacyId: number;
        medicineId: number;
        quantity: number;
        reservedQuantity: number;
        unitPrice: string;
        isAvailable: boolean;
        brandName: string;
        documentRequirement: string;
        medIsActive: boolean;
        reqQty: number;
      }> = [];

      for (const invId of params.sortedInventoryIds) {
        const result = await client.query<{
          inv_id: number;
          pharmacy_id: number;
          medicine_id: number;
          quantity: number;
          reserved_quantity: number;
          unit_price: string;
          is_available: boolean;
          brand_name: string;
          document_requirement: string;
          med_is_active: boolean;
        }>(
          `SELECT
             pi.id AS inv_id,
             pi.pharmacy_id,
             pi.medicine_id,
             pi.quantity,
             pi.reserved_quantity,
             pi.unit_price,
             pi.is_available,
             m.brand_name,
             m.document_requirement,
             m.is_active AS med_is_active
           FROM pharmacy_inventory pi
           INNER JOIN medicines m ON m.id = pi.medicine_id
           WHERE pi.id = $1
           FOR UPDATE OF pi`,
          [invId],
        );

        const row = result.rows[0];
        if (!row) {
          return { status: 404 as const, error: `Inventory listing #${invId} not found` };
        }
        if (row.pharmacy_id !== params.pharmacyId) {
          return {
            status: 400 as const,
            error: 'All reserved medicines in a single reservation must belong to the same pharmacy',
          };
        }
        if (!row.med_is_active) {
          return {
            status: 400 as const,
            error: `${row.brand_name} is no longer active in the medicine catalog`,
          };
        }

        const reqQty = params.qtyByInventory.get(invId)!;
        const stockCheck = canReserveQuantity(
          row.quantity,
          row.reserved_quantity,
          reqQty,
          row.is_available,
        );
        if (!stockCheck.ok) {
          return { status: 409 as const, error: `${row.brand_name}: ${stockCheck.reason}` };
        }

        if (row.document_requirement !== 'NONE') {
          const uploaded = params.fileByInventoryId.get(invId);
          if (!uploaded) {
            return {
              status: 400 as const,
              error: `${row.brand_name} requires a ${
                row.document_requirement === 'CONTROLLED_AUTH'
                  ? 'controlled medication authorization'
                  : 'valid prescription'
              } upload`,
            };
          }
          const fileCheck = validateUploadMetadata(
            uploaded.mimetype,
            uploaded.originalname,
            uploaded.size,
            params.maxBytes,
          );
          if (!fileCheck.ok) {
            return { status: 400 as const, error: `${row.brand_name}: ${fileCheck.reason}` };
          }
        }

        lockedRows.push({
          invId: row.inv_id,
          pharmacyId: row.pharmacy_id,
          medicineId: row.medicine_id,
          quantity: row.quantity,
          reservedQuantity: row.reserved_quantity,
          unitPrice: String(row.unit_price),
          isAvailable: row.is_available,
          brandName: row.brand_name,
          documentRequirement: row.document_requirement,
          medIsActive: row.med_is_active,
          reqQty,
        });
      }

      const reservationCode = generateReservationCode();
      const expiresAt = new Date(Date.now() + params.expiryMinutes * 60_000);
      const insertedRes = await client.query(
        `INSERT INTO reservations (
           reservation_code, user_id, pharmacy_id, status, customer_notes, expires_at
         )
         VALUES ($1, $2, $3, 'PENDING', $4, $5)
         RETURNING *`,
        [reservationCode, params.customerId, params.pharmacyId, params.customerNotes, expiresAt],
      );
      const reservation = mapReservation(insertedRes.rows[0]);

      let hasDocuments = false;

      for (const item of lockedRows) {
        const requiresDocument = item.documentRequirement !== 'NONE';
        const insertedItem = await client.query(
          `INSERT INTO reservation_items (
             reservation_id, inventory_id, medicine_id, quantity,
             unit_price, requires_document, document_requirement
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [
            reservation.id,
            item.invId,
            item.medicineId,
            item.reqQty,
            item.unitPrice,
            requiresDocument,
            item.documentRequirement,
          ],
        );
        const resItem = mapReservationItem(insertedItem.rows[0]);

        if (requiresDocument) {
          hasDocuments = true;
          const uploaded = params.fileByInventoryId.get(item.invId)!;
          const check = validateUploadMetadata(
            uploaded.mimetype,
            uploaded.originalname,
            uploaded.size,
            params.maxBytes,
          );
          const storedFilename = generateSafeStoredFilename(check.ext!);
          const destPath = resolvePrivateUploadPath(storedFilename);
          await fs.writeFile(destPath, uploaded.buffer);
          params.writtenFilesOut.push(destPath);

          await client.query(
            `INSERT INTO prescription_documents (
               reservation_item_id, user_id, stored_filename, original_filename,
               mime_type, file_size, verification_status, is_current
             )
             VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', true)`,
            [
              resItem.id,
              params.customerId,
              storedFilename,
              uploaded.originalname.slice(0, 180),
              uploaded.mimetype,
              uploaded.size,
            ],
          );
        }

        const newReserved = item.reservedQuantity + item.reqQty;
        await client.query(
          `UPDATE pharmacy_inventory
           SET reserved_quantity = $1, updated_at = NOW()
           WHERE id = $2`,
          [newReserved, item.invId],
        );

        await client.query(
          `INSERT INTO inventory_logs (
             inventory_id, pharmacy_id, medicine_id, reservation_id, action_type,
             quantity_change, reserved_change, quantity_before, quantity_after,
             reserved_before, reserved_after, actor_role, actor_id, notes
           )
           VALUES ($1, $2, $3, $4, 'RESERVE', 0, $5, $6, $6, $7, $8, 'CUSTOMER', $9, $10)`,
          [
            item.invId,
            item.pharmacyId,
            item.medicineId,
            reservation.id,
            item.reqQty,
            item.quantity,
            item.reservedQuantity,
            newReserved,
            params.customerId,
            `Reserved via ${reservationCode}`,
          ],
        );
      }

      await notificationRepository.insert(
        {
          recipientRole: 'PHARMACY_MANAGER',
          recipientId: pharmacy.managerId,
          type: hasDocuments ? 'PRESCRIPTION_REVIEW_REQUIRED' : 'NEW_RESERVATION',
          title: hasDocuments
            ? 'New Reservation & Prescription to Review'
            : 'New Pickup Reservation',
          message: `Reservation ${reservationCode} at ${pharmacy.name} (${lockedRows.length} item${
            lockedRows.length > 1 ? 's' : ''
          }) awaits your review.`,
          referenceType: 'RESERVATION',
          referenceId: reservation.id,
        },
        client,
      );

      return { status: 201 as const, reservation };
    });
  },

  async listByCustomer(userId: number, statusFilter: string | null) {
    const res = statusFilter
      ? await pool.query(
          `SELECT * FROM reservations
           WHERE user_id = $1 AND status = $2
           ORDER BY created_at DESC`,
          [userId, statusFilter],
        )
      : await pool.query(
          'SELECT * FROM reservations WHERE user_id = $1 ORDER BY created_at DESC',
          [userId],
        );
    return res.rows.map(mapReservation);
  },

  async listManagerPharmacyIds(managerId: number): Promise<number[]> {
    const res = await pool.query<{ id: number }>(
      'SELECT id FROM pharmacies WHERE manager_id = $1',
      [managerId],
    );
    return res.rows.map((p) => p.id);
  },

  async listByPharmacyIds(pharmacyIds: number[], statusFilter: string | null) {
    if (pharmacyIds.length === 0) return [];
    const res = statusFilter
      ? await pool.query(
          `SELECT * FROM reservations
           WHERE pharmacy_id = ANY($1::int[]) AND status = $2
           ORDER BY created_at DESC`,
          [pharmacyIds, statusFilter],
        )
      : await pool.query(
          `SELECT * FROM reservations
           WHERE pharmacy_id = ANY($1::int[])
           ORDER BY created_at DESC`,
          [pharmacyIds],
        );
    return res.rows.map(mapReservation);
  },

  async listAll(statusFilter: string | null, limit = 200) {
    const res = statusFilter
      ? await pool.query(
          `SELECT * FROM reservations
           WHERE status = $1
           ORDER BY created_at DESC
           LIMIT $2`,
          [statusFilter, limit],
        )
      : await pool.query(
          'SELECT * FROM reservations ORDER BY created_at DESC LIMIT $1',
          [limit],
        );
    return res.rows.map(mapReservation);
  },

  async findById(id: number) {
    const res = await pool.query('SELECT * FROM reservations WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? mapReservation(res.rows[0]) : null;
  },

  async findPharmacyById(id: number) {
    const res = await pool.query('SELECT * FROM pharmacies WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? mapPharmacy(res.rows[0]) : null;
  },

  async hydrateReservations(resRows: ReservationRow[]) {
    if (resRows.length === 0) return [];
    const resIds = resRows.map((r) => r.id);
    const pharmacyIds = Array.from(new Set(resRows.map((r) => r.pharmacyId)));
    const userIds = Array.from(new Set(resRows.map((r) => r.userId)));

    const [pharmRes, customerRes, itemRes] = await Promise.all([
      pool.query('SELECT * FROM pharmacies WHERE id = ANY($1::int[])', [pharmacyIds]),
      pool.query<{ id: number; fullName: string; email: string; phone: string | null }>(
        `SELECT id, full_name AS "fullName", email, phone
         FROM users
         WHERE id = ANY($1::int[])`,
        [userIds],
      ),
      pool.query<{
        id: number;
        reservationId: number;
        inventoryId: number;
        medicineId: number;
        quantity: number;
        unitPrice: string;
        requiresDocument: boolean;
        documentRequirement: string;
        brandName: string;
        genericName: string;
        strength: string;
        dosageForm: string;
      }>(
        `SELECT
           ri.id,
           ri.reservation_id AS "reservationId",
           ri.inventory_id AS "inventoryId",
           ri.medicine_id AS "medicineId",
           ri.quantity,
           ri.unit_price AS "unitPrice",
           ri.requires_document AS "requiresDocument",
           ri.document_requirement AS "documentRequirement",
           m.brand_name AS "brandName",
           m.generic_name AS "genericName",
           m.strength,
           m.dosage_form AS "dosageForm"
         FROM reservation_items ri
         INNER JOIN medicines m ON ri.medicine_id = m.id
         WHERE ri.reservation_id = ANY($1::int[])`,
        [resIds],
      ),
    ]);

    const itemIds = itemRes.rows.map((i) => i.id);
    const docRows =
      itemIds.length > 0
        ? (
            await pool.query<{
              id: number;
              reservationItemId: number;
              originalFilename: string;
              mimeType: string;
              fileSize: number;
              verificationStatus: string;
              reviewNotes: string | null;
              reviewedAt: Date | null;
              isCurrent: boolean;
              createdAt: Date;
            }>(
              `SELECT
                 id,
                 reservation_item_id AS "reservationItemId",
                 original_filename AS "originalFilename",
                 mime_type AS "mimeType",
                 file_size AS "fileSize",
                 verification_status AS "verificationStatus",
                 review_notes AS "reviewNotes",
                 reviewed_at AS "reviewedAt",
                 is_current AS "isCurrent",
                 created_at AS "createdAt"
               FROM prescription_documents
               WHERE reservation_item_id = ANY($1::int[])
               ORDER BY created_at DESC`,
              [itemIds],
            )
          ).rows
        : [];

    const pharmMap = new Map(pharmRes.rows.map((p) => {
      const mapped = mapPharmacy(p);
      return [mapped.id, mapped];
    }));
    const custMap = new Map(customerRes.rows.map((u) => [u.id, u]));
    const docsByItem = new Map<number, typeof docRows>();
    for (const d of docRows) {
      const arr = docsByItem.get(d.reservationItemId) ?? [];
      arr.push(d);
      docsByItem.set(d.reservationItemId, arr);
    }
    const itemsByRes = new Map<
      number,
      Array<(typeof itemRes.rows)[number] & { documents: typeof docRows }>
    >();
    for (const it of itemRes.rows) {
      const arr = itemsByRes.get(it.reservationId) ?? [];
      arr.push({ ...it, documents: docsByItem.get(it.id) ?? [] });
      itemsByRes.set(it.reservationId, arr);
    }

    return resRows.map((r) => {
      const items = itemsByRes.get(r.id) ?? [];
      const totalAmount = items.reduce(
        (sum, it) => sum + Number(it.unitPrice) * it.quantity,
        0,
      );
      return {
        ...r,
        pharmacy: pharmMap.get(r.pharmacyId) ?? null,
        customer: custMap.get(r.userId) ?? null,
        items,
        totalAmount: Math.round(totalAmount * 100) / 100,
      };
    });
  },

  async cancelReservationAtomic(id: number, actorRole: UserRole, actorId: number) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<{
        id: number;
        reservation_code: string;
        user_id: number;
        pharmacy_id: number;
        status: ReservationStatus;
      }>('SELECT * FROM reservations WHERE id = $1 FOR UPDATE', [id]);
      const resRow = lockRes.rows[0];
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      if (actorRole === 'CUSTOMER' && resRow.user_id !== actorId) {
        return { status: 403 as const, error: 'You cannot cancel another customer’s reservation' };
      }

      const transition = canTransitionReservation(resRow.status, 'CANCELLED', actorRole);
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const itemsRes = await client.query(
        'SELECT * FROM reservation_items WHERE reservation_id = $1',
        [id],
      );
      const sortedItems = itemsRes.rows
        .map(mapReservationItem)
        .sort((a, b) => a.inventoryId - b.inventoryId);

      for (const item of sortedItems) {
        const invRes = await client.query<{
          id: number;
          quantity: number;
          reserved_quantity: number;
        }>(
          'SELECT id, quantity, reserved_quantity FROM pharmacy_inventory WHERE id = $1 FOR UPDATE',
          [item.inventoryId],
        );
        const inv = invRes.rows[0];
        const releaseQty = Math.min(item.quantity, inv.reserved_quantity);
        const newReserved = inv.reserved_quantity - releaseQty;

        await client.query(
          `UPDATE pharmacy_inventory
           SET reserved_quantity = $1, updated_at = NOW()
           WHERE id = $2`,
          [newReserved, inv.id],
        );

        await client.query(
          `INSERT INTO inventory_logs (
             inventory_id, pharmacy_id, medicine_id, reservation_id, action_type,
             quantity_change, reserved_change, quantity_before, quantity_after,
             reserved_before, reserved_after, actor_role, actor_id, notes
           )
           VALUES ($1, $2, $3, $4, 'RELEASE', 0, $5, $6, $6, $7, $8, $9, $10, $11)`,
          [
            inv.id,
            resRow.pharmacy_id,
            item.medicineId,
            resRow.id,
            -releaseQty,
            inv.quantity,
            inv.reserved_quantity,
            newReserved,
            actorRole,
            actorId,
            `Cancelled reservation ${resRow.reservation_code}`,
          ],
        );
      }

      const updatedRes = await client.query(
        `UPDATE reservations
         SET status = 'CANCELLED', cancelled_at = NOW(), updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id],
      );

      const pharm = await client.query<{ manager_id: number; name: string }>(
        'SELECT manager_id, name FROM pharmacies WHERE id = $1 LIMIT 1',
        [resRow.pharmacy_id],
      );

      if (pharm.rows[0]) {
        await notificationRepository.insert(
          {
            recipientRole: 'PHARMACY_MANAGER',
            recipientId: pharm.rows[0].manager_id,
            type: 'RESERVATION_CANCELLED',
            title: 'Reservation Cancelled',
            message: `Customer cancelled reservation ${resRow.reservation_code} at ${pharm.rows[0].name}. Reserved stock was released.`,
            referenceType: 'RESERVATION',
            referenceId: resRow.id,
          },
          client,
        );
      }
      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: resRow.user_id,
          type: 'RESERVATION_CANCELLED',
          title: 'Reservation Cancelled',
          message: `Your reservation ${resRow.reservation_code} has been cancelled.`,
          referenceType: 'RESERVATION',
          referenceId: resRow.id,
        },
        client,
      );

      return { status: 200 as const, reservation: mapReservation(updatedRes.rows[0]) };
    });
  },

  async confirmReservationAtomic(id: number, managerId: number) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<{
        id: number;
        reservation_code: string;
        user_id: number;
        pharmacy_id: number;
        status: ReservationStatus;
      }>('SELECT * FROM reservations WHERE id = $1 FOR UPDATE', [id]);
      const resRow = lockRes.rows[0];
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      const pharm = await client.query<{ manager_id: number; name: string }>(
        'SELECT manager_id, name FROM pharmacies WHERE id = $1 LIMIT 1',
        [resRow.pharmacy_id],
      );
      if (!pharm.rows[0] || pharm.rows[0].manager_id !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const transition = canTransitionReservation(resRow.status, 'CONFIRMED', 'PHARMACY_MANAGER');
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const itemsRes = await client.query(
        'SELECT * FROM reservation_items WHERE reservation_id = $1',
        [id],
      );
      const items = itemsRes.rows.map(mapReservationItem);

      const itemIds = items.map((i) => i.id);
      const docs =
        itemIds.length > 0
          ? (
              await client.query<{
                reservation_item_id: number;
                verification_status: string;
              }>(
                `SELECT reservation_item_id, verification_status
                 FROM prescription_documents
                 WHERE reservation_item_id = ANY($1::int[]) AND is_current = true`,
                [itemIds],
              )
            ).rows
          : [];

      const docStatusByItem = new Map<number, VerificationStatus>(
        docs.map((d) => [d.reservation_item_id, d.verification_status as VerificationStatus]),
      );

      const docGate = canConfirmReservationWithDocuments(
        items.map((it) => ({
          id: it.id,
          requiresDocument: it.requiresDocument,
          currentDocumentStatus: docStatusByItem.get(it.id) ?? null,
        })),
      );

      if (!docGate.ok) {
        return { status: 400 as const, error: docGate.reason! };
      }

      const updatedRes = await client.query(
        `UPDATE reservations
         SET status = 'CONFIRMED', confirmed_at = NOW(), updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id],
      );

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: resRow.user_id,
          type: 'RESERVATION_CONFIRMED',
          title: 'Reservation Confirmed',
          message: `${pharm.rows[0].name} confirmed your reservation ${resRow.reservation_code}.`,
          referenceType: 'RESERVATION',
          referenceId: resRow.id,
        },
        client,
      );

      return { status: 200 as const, reservation: mapReservation(updatedRes.rows[0]) };
    });
  },

  async rejectReservationAtomic(id: number, managerId: number, reason: string) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<{
        id: number;
        reservation_code: string;
        user_id: number;
        pharmacy_id: number;
        status: ReservationStatus;
      }>('SELECT * FROM reservations WHERE id = $1 FOR UPDATE', [id]);
      const resRow = lockRes.rows[0];
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      const pharm = await client.query<{ manager_id: number; name: string }>(
        'SELECT manager_id, name FROM pharmacies WHERE id = $1 LIMIT 1',
        [resRow.pharmacy_id],
      );
      if (!pharm.rows[0] || pharm.rows[0].manager_id !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const transition = canTransitionReservation(resRow.status, 'REJECTED', 'PHARMACY_MANAGER');
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const itemsRes = await client.query(
        'SELECT * FROM reservation_items WHERE reservation_id = $1',
        [id],
      );
      const sortedItems = itemsRes.rows
        .map(mapReservationItem)
        .sort((a, b) => a.inventoryId - b.inventoryId);

      for (const item of sortedItems) {
        const invRes = await client.query<{
          id: number;
          quantity: number;
          reserved_quantity: number;
        }>(
          'SELECT id, quantity, reserved_quantity FROM pharmacy_inventory WHERE id = $1 FOR UPDATE',
          [item.inventoryId],
        );
        const inv = invRes.rows[0];
        const releaseQty = Math.min(item.quantity, inv.reserved_quantity);
        const newReserved = inv.reserved_quantity - releaseQty;

        await client.query(
          `UPDATE pharmacy_inventory
           SET reserved_quantity = $1, updated_at = NOW()
           WHERE id = $2`,
          [newReserved, inv.id],
        );

        await client.query(
          `INSERT INTO inventory_logs (
             inventory_id, pharmacy_id, medicine_id, reservation_id, action_type,
             quantity_change, reserved_change, quantity_before, quantity_after,
             reserved_before, reserved_after, actor_role, actor_id, notes
           )
           VALUES ($1, $2, $3, $4, 'RELEASE', 0, $5, $6, $6, $7, $8, 'PHARMACY_MANAGER', $9, $10)`,
          [
            inv.id,
            resRow.pharmacy_id,
            item.medicineId,
            resRow.id,
            -releaseQty,
            inv.quantity,
            inv.reserved_quantity,
            newReserved,
            managerId,
            `Rejected reservation ${resRow.reservation_code}: ${reason}`,
          ],
        );
      }

      const updatedRes = await client.query(
        `UPDATE reservations
         SET status = 'REJECTED', rejection_reason = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [reason, id],
      );

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: resRow.user_id,
          type: 'RESERVATION_REJECTED',
          title: 'Reservation Rejected',
          message: `${pharm.rows[0].name} rejected reservation ${resRow.reservation_code}: ${reason}`,
          referenceType: 'RESERVATION',
          referenceId: resRow.id,
        },
        client,
      );

      return { status: 200 as const, reservation: mapReservation(updatedRes.rows[0]) };
    });
  },

  async markReadyAtomic(id: number, managerId: number) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<{
        id: number;
        reservation_code: string;
        user_id: number;
        pharmacy_id: number;
        status: ReservationStatus;
      }>('SELECT * FROM reservations WHERE id = $1 FOR UPDATE', [id]);
      const resRow = lockRes.rows[0];
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      const pharm = await client.query<{ manager_id: number; name: string }>(
        'SELECT manager_id, name FROM pharmacies WHERE id = $1 LIMIT 1',
        [resRow.pharmacy_id],
      );
      if (!pharm.rows[0] || pharm.rows[0].manager_id !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const transition = canTransitionReservation(
        resRow.status,
        'READY_FOR_PICKUP',
        'PHARMACY_MANAGER',
      );
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const updatedRes = await client.query(
        `UPDATE reservations
         SET status = 'READY_FOR_PICKUP', ready_at = NOW(), updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id],
      );

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: resRow.user_id,
          type: 'READY_FOR_PICKUP',
          title: 'Medicine Ready for Pickup',
          message: `Your reservation ${resRow.reservation_code} is ready for pickup at ${pharm.rows[0].name}.`,
          referenceType: 'RESERVATION',
          referenceId: resRow.id,
        },
        client,
      );

      return { status: 200 as const, reservation: mapReservation(updatedRes.rows[0]) };
    });
  },

  async pickupReservationAtomic(id: number, managerId: number) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<{
        id: number;
        reservation_code: string;
        user_id: number;
        pharmacy_id: number;
        status: ReservationStatus;
      }>('SELECT * FROM reservations WHERE id = $1 FOR UPDATE', [id]);
      const resRow = lockRes.rows[0];
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      const pharm = await client.query<{ manager_id: number; name: string }>(
        'SELECT manager_id, name FROM pharmacies WHERE id = $1 LIMIT 1',
        [resRow.pharmacy_id],
      );
      if (!pharm.rows[0] || pharm.rows[0].manager_id !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const transition = canTransitionReservation(resRow.status, 'PICKED_UP', 'PHARMACY_MANAGER');
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const itemsRes = await client.query(
        'SELECT * FROM reservation_items WHERE reservation_id = $1',
        [id],
      );
      const sortedItems = itemsRes.rows
        .map(mapReservationItem)
        .sort((a, b) => a.inventoryId - b.inventoryId);

      for (const item of sortedItems) {
        const invRes = await client.query<{
          id: number;
          quantity: number;
          reserved_quantity: number;
        }>(
          'SELECT id, quantity, reserved_quantity FROM pharmacy_inventory WHERE id = $1 FOR UPDATE',
          [item.inventoryId],
        );
        const inv = invRes.rows[0];
        const deductQty = item.quantity;
        if (inv.quantity < deductQty || inv.reserved_quantity < deductQty) {
          return {
            status: 409 as const,
            error: 'Inventory invariant mismatch detected during pickup confirmation',
          };
        }
        const newQty = inv.quantity - deductQty;
        const newReserved = inv.reserved_quantity - deductQty;

        await client.query(
          `UPDATE pharmacy_inventory
           SET quantity = $1, reserved_quantity = $2, updated_at = NOW()
           WHERE id = $3`,
          [newQty, newReserved, inv.id],
        );

        await client.query(
          `INSERT INTO inventory_logs (
             inventory_id, pharmacy_id, medicine_id, reservation_id, action_type,
             quantity_change, reserved_change, quantity_before, quantity_after,
             reserved_before, reserved_after, actor_role, actor_id, notes
           )
           VALUES ($1, $2, $3, $4, 'PICKUP_DEDUCT', $5, $5, $6, $7, $8, $9, 'PHARMACY_MANAGER', $10, $11)`,
          [
            inv.id,
            resRow.pharmacy_id,
            item.medicineId,
            resRow.id,
            -deductQty,
            inv.quantity,
            newQty,
            inv.reserved_quantity,
            newReserved,
            managerId,
            `Pickup completed for ${resRow.reservation_code}`,
          ],
        );
      }

      const updatedRes = await client.query(
        `UPDATE reservations
         SET status = 'PICKED_UP', picked_up_at = NOW(), updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id],
      );

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: resRow.user_id,
          type: 'RESERVATION_PICKED_UP',
          title: 'Pickup Completed',
          message: `Thank you for picking up reservation ${resRow.reservation_code} at ${pharm.rows[0].name}.`,
          referenceType: 'RESERVATION',
          referenceId: resRow.id,
        },
        client,
      );

      return { status: 200 as const, reservation: mapReservation(updatedRes.rows[0]) };
    });
  },

  async expirePendingReservationsAtomic(): Promise<number> {
    return withTransaction(async (client) => {
      const expiredResResult = await client.query<{
        id: number;
        reservation_code: string;
        user_id: number;
        pharmacy_id: number;
        status: string;
      }>(
        `SELECT id, reservation_code, user_id, pharmacy_id, status
         FROM reservations
         WHERE status IN ('PENDING', 'CONFIRMED', 'READY_FOR_PICKUP')
           AND expires_at <= NOW()
         ORDER BY id ASC
         FOR UPDATE SKIP LOCKED`,
      );

      const expiredRows = expiredResResult.rows;
      if (expiredRows.length === 0) return 0;

      for (const resRow of expiredRows) {
        const itemsRes = await client.query(
          'SELECT * FROM reservation_items WHERE reservation_id = $1',
          [resRow.id],
        );
        const sortedItems = itemsRes.rows
          .map(mapReservationItem)
          .sort((a, b) => a.inventoryId - b.inventoryId);

        for (const item of sortedItems) {
          const invResult = await client.query<{
            id: number;
            quantity: number;
            reserved_quantity: number;
          }>(
            `SELECT id, quantity, reserved_quantity
             FROM pharmacy_inventory
             WHERE id = $1
             FOR UPDATE`,
            [item.inventoryId],
          );
          const inv = invResult.rows[0];

          if (inv) {
            const releaseQty = Math.min(item.quantity, inv.reserved_quantity);
            const newReserved = inv.reserved_quantity - releaseQty;

            await client.query(
              `UPDATE pharmacy_inventory
               SET reserved_quantity = $1, updated_at = NOW()
               WHERE id = $2`,
              [newReserved, inv.id],
            );

            await client.query(
              `INSERT INTO inventory_logs (
                 inventory_id, pharmacy_id, medicine_id, reservation_id, action_type,
                 quantity_change, reserved_change, quantity_before, quantity_after,
                 reserved_before, reserved_after, actor_role, actor_id, notes
               )
               VALUES ($1, $2, $3, $4, 'EXPIRE_RELEASE', 0, $5, $6, $6, $7, $8, 'SYSTEM', NULL, $9)`,
              [
                inv.id,
                resRow.pharmacy_id,
                item.medicineId,
                resRow.id,
                -releaseQty,
                inv.quantity,
                inv.reserved_quantity,
                newReserved,
                `Automatic expiration release for ${resRow.reservation_code}`,
              ],
            );
          }
        }

        await client.query(
          `UPDATE reservations
           SET status = 'EXPIRED', expired_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [resRow.id],
        );

        await notificationRepository.insert(
          {
            recipientRole: 'CUSTOMER',
            recipientId: resRow.user_id,
            type: 'RESERVATION_EXPIRED',
            title: 'Reservation Expired',
            message: `Your pickup reservation ${resRow.reservation_code} has expired and reserved stock was released.`,
            referenceType: 'RESERVATION',
            referenceId: resRow.id,
          },
          client,
        );

        const pharmRes = await client.query<{ manager_id: number; name: string }>(
          'SELECT manager_id, name FROM pharmacies WHERE id = $1 LIMIT 1',
          [resRow.pharmacy_id],
        );

        if (pharmRes.rows[0]) {
          await notificationRepository.insert(
            {
              recipientRole: 'PHARMACY_MANAGER',
              recipientId: pharmRes.rows[0].manager_id,
              type: 'RESERVATION_EXPIRED',
              title: 'Reservation Expired',
              message: `Reservation ${resRow.reservation_code} at ${pharmRes.rows[0].name} expired and reserved stock was released.`,
              referenceType: 'RESERVATION',
              referenceId: resRow.id,
            },
            client,
          );
        }
      }

      return expiredRows.length;
    });
  },
};
