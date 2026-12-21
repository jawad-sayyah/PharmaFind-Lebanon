import fs from 'node:fs/promises';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  inventoryLogs,
  medicines,
  pharmacies,
  pharmacyInventory,
  prescriptionDocuments,
  reservationItems,
  reservations,
  users,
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
    return db.transaction(async (tx) => {
      const pharmRows = await tx
        .select()
        .from(pharmacies)
        .where(eq(pharmacies.id, params.pharmacyId))
        .limit(1);
      const pharmacy = pharmRows[0];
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
        const result = await tx.execute(sql`
          SELECT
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
          WHERE pi.id = ${invId}
          FOR UPDATE OF pi
        `);

        const row = result.rows[0] as
          | {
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
            }
          | undefined;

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
          unitPrice: row.unit_price,
          isAvailable: row.is_available,
          brandName: row.brand_name,
          documentRequirement: row.document_requirement,
          medIsActive: row.med_is_active,
          reqQty,
        });
      }

      const reservationCode = generateReservationCode();
      const expiresAt = new Date(Date.now() + params.expiryMinutes * 60_000);
      const insertedRes = await tx
        .insert(reservations)
        .values({
          reservationCode,
          userId: params.customerId,
          pharmacyId: params.pharmacyId,
          status: 'PENDING',
          customerNotes: params.customerNotes,
          expiresAt,
        })
        .returning();
      const reservation = insertedRes[0];

      let hasDocuments = false;

      for (const item of lockedRows) {
        const requiresDocument = item.documentRequirement !== 'NONE';
        const insertedItem = await tx
          .insert(reservationItems)
          .values({
            reservationId: reservation.id,
            inventoryId: item.invId,
            medicineId: item.medicineId,
            quantity: item.reqQty,
            unitPrice: item.unitPrice,
            requiresDocument,
            documentRequirement: item.documentRequirement,
          })
          .returning();
        const resItem = insertedItem[0];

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

          await tx.insert(prescriptionDocuments).values({
            reservationItemId: resItem.id,
            userId: params.customerId,
            storedFilename,
            originalFilename: uploaded.originalname.slice(0, 180),
            mimeType: uploaded.mimetype,
            fileSize: uploaded.size,
            verificationStatus: 'PENDING',
            isCurrent: true,
          });
        }

        const newReserved = item.reservedQuantity + item.reqQty;
        await tx
          .update(pharmacyInventory)
          .set({ reservedQuantity: newReserved, updatedAt: new Date() })
          .where(eq(pharmacyInventory.id, item.invId));

        await tx.insert(inventoryLogs).values({
          inventoryId: item.invId,
          pharmacyId: item.pharmacyId,
          medicineId: item.medicineId,
          reservationId: reservation.id,
          actionType: 'RESERVE',
          quantityChange: 0,
          reservedChange: item.reqQty,
          quantityBefore: item.quantity,
          quantityAfter: item.quantity,
          reservedBefore: item.reservedQuantity,
          reservedAfter: newReserved,
          actorRole: 'CUSTOMER',
          actorId: params.customerId,
          notes: `Reserved via ${reservationCode}`,
        });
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
        tx,
      );

      return { status: 201 as const, reservation };
    });
  },

  async listByCustomer(userId: number, statusFilter: string | null) {
    const conds = [eq(reservations.userId, userId)];
    if (statusFilter) conds.push(eq(reservations.status, statusFilter));
    return db
      .select()
      .from(reservations)
      .where(and(...conds))
      .orderBy(desc(reservations.createdAt));
  },

  async listManagerPharmacyIds(managerId: number): Promise<number[]> {
    const owned = await db
      .select({ id: pharmacies.id })
      .from(pharmacies)
      .where(eq(pharmacies.managerId, managerId));
    return owned.map((p) => p.id);
  },

  async listByPharmacyIds(pharmacyIds: number[], statusFilter: string | null) {
    if (pharmacyIds.length === 0) return [];
    const conds = [inArray(reservations.pharmacyId, pharmacyIds)];
    if (statusFilter) conds.push(eq(reservations.status, statusFilter));
    return db
      .select()
      .from(reservations)
      .where(and(...conds))
      .orderBy(desc(reservations.createdAt));
  },

  async listAll(statusFilter: string | null, limit = 200) {
    return db
      .select()
      .from(reservations)
      .where(statusFilter ? eq(reservations.status, statusFilter) : undefined)
      .orderBy(desc(reservations.createdAt))
      .limit(limit);
  },

  async findById(id: number) {
    const rows = await db.select().from(reservations).where(eq(reservations.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async findPharmacyById(id: number) {
    const rows = await db.select().from(pharmacies).where(eq(pharmacies.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async hydrateReservations(resRows: Array<typeof reservations.$inferSelect>) {
    if (resRows.length === 0) return [];
    const resIds = resRows.map((r) => r.id);
    const pharmacyIds = Array.from(new Set(resRows.map((r) => r.pharmacyId)));
    const userIds = Array.from(new Set(resRows.map((r) => r.userId)));

    const [pharmRows, customerRows, itemRows] = await Promise.all([
      db.select().from(pharmacies).where(inArray(pharmacies.id, pharmacyIds)),
      db
        .select({ id: users.id, fullName: users.fullName, email: users.email, phone: users.phone })
        .from(users)
        .where(inArray(users.id, userIds)),
      db
        .select({
          id: reservationItems.id,
          reservationId: reservationItems.reservationId,
          inventoryId: reservationItems.inventoryId,
          medicineId: reservationItems.medicineId,
          quantity: reservationItems.quantity,
          unitPrice: reservationItems.unitPrice,
          requiresDocument: reservationItems.requiresDocument,
          documentRequirement: reservationItems.documentRequirement,
          brandName: medicines.brandName,
          genericName: medicines.genericName,
          strength: medicines.strength,
          dosageForm: medicines.dosageForm,
        })
        .from(reservationItems)
        .innerJoin(medicines, eq(reservationItems.medicineId, medicines.id))
        .where(inArray(reservationItems.reservationId, resIds)),
    ]);

    const itemIds = itemRows.map((i) => i.id);
    const docRows =
      itemIds.length > 0
        ? await db
            .select({
              id: prescriptionDocuments.id,
              reservationItemId: prescriptionDocuments.reservationItemId,
              originalFilename: prescriptionDocuments.originalFilename,
              mimeType: prescriptionDocuments.mimeType,
              fileSize: prescriptionDocuments.fileSize,
              verificationStatus: prescriptionDocuments.verificationStatus,
              reviewNotes: prescriptionDocuments.reviewNotes,
              reviewedAt: prescriptionDocuments.reviewedAt,
              isCurrent: prescriptionDocuments.isCurrent,
              createdAt: prescriptionDocuments.createdAt,
            })
            .from(prescriptionDocuments)
            .where(inArray(prescriptionDocuments.reservationItemId, itemIds))
            .orderBy(desc(prescriptionDocuments.createdAt))
        : [];

    const pharmMap = new Map(pharmRows.map((p) => [p.id, p]));
    const custMap = new Map(customerRows.map((u) => [u.id, u]));
    const docsByItem = new Map<number, typeof docRows>();
    for (const d of docRows) {
      const arr = docsByItem.get(d.reservationItemId) ?? [];
      arr.push(d);
      docsByItem.set(d.reservationItemId, arr);
    }
    const itemsByRes = new Map<
      number,
      Array<(typeof itemRows)[number] & { documents: typeof docRows }>
    >();
    for (const it of itemRows) {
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
    return db.transaction(async (tx) => {
      const lockRes = await tx.execute(sql`SELECT * FROM reservations WHERE id = ${id} FOR UPDATE`);
      const resRow = lockRes.rows[0] as
        | {
            id: number;
            reservation_code: string;
            user_id: number;
            pharmacy_id: number;
            status: ReservationStatus;
          }
        | undefined;
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      if (actorRole === 'CUSTOMER' && resRow.user_id !== actorId) {
        return { status: 403 as const, error: 'You cannot cancel another customer’s reservation' };
      }

      const transition = canTransitionReservation(resRow.status, 'CANCELLED', actorRole);
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const items = await tx
        .select()
        .from(reservationItems)
        .where(eq(reservationItems.reservationId, id));
      const sortedItems = [...items].sort((a, b) => a.inventoryId - b.inventoryId);

      for (const item of sortedItems) {
        const invRes = await tx.execute(sql`
          SELECT id, quantity, reserved_quantity FROM pharmacy_inventory WHERE id = ${item.inventoryId} FOR UPDATE
        `);
        const inv = invRes.rows[0] as { id: number; quantity: number; reserved_quantity: number };
        const releaseQty = Math.min(item.quantity, inv.reserved_quantity);
        const newReserved = inv.reserved_quantity - releaseQty;

        await tx
          .update(pharmacyInventory)
          .set({ reservedQuantity: newReserved, updatedAt: new Date() })
          .where(eq(pharmacyInventory.id, inv.id));

        await tx.insert(inventoryLogs).values({
          inventoryId: inv.id,
          pharmacyId: resRow.pharmacy_id,
          medicineId: item.medicineId,
          reservationId: resRow.id,
          actionType: 'RELEASE',
          quantityChange: 0,
          reservedChange: -releaseQty,
          quantityBefore: inv.quantity,
          quantityAfter: inv.quantity,
          reservedBefore: inv.reserved_quantity,
          reservedAfter: newReserved,
          actorRole,
          actorId,
          notes: `Cancelled reservation ${resRow.reservation_code}`,
        });
      }

      const updated = await tx
        .update(reservations)
        .set({ status: 'CANCELLED', cancelledAt: new Date(), updatedAt: new Date() })
        .where(eq(reservations.id, id))
        .returning();

      const pharm = await tx
        .select({ managerId: pharmacies.managerId, name: pharmacies.name })
        .from(pharmacies)
        .where(eq(pharmacies.id, resRow.pharmacy_id))
        .limit(1);

      if (pharm[0]) {
        await notificationRepository.insert(
          {
            recipientRole: 'PHARMACY_MANAGER',
            recipientId: pharm[0].managerId,
            type: 'RESERVATION_CANCELLED',
            title: 'Reservation Cancelled',
            message: `Customer cancelled reservation ${resRow.reservation_code} at ${pharm[0].name}. Reserved stock was released.`,
            referenceType: 'RESERVATION',
            referenceId: resRow.id,
          },
          tx,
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
        tx,
      );

      return { status: 200 as const, reservation: updated[0] };
    });
  },

  async confirmReservationAtomic(id: number, managerId: number) {
    return db.transaction(async (tx) => {
      const lockRes = await tx.execute(sql`SELECT * FROM reservations WHERE id = ${id} FOR UPDATE`);
      const resRow = lockRes.rows[0] as
        | {
            id: number;
            reservation_code: string;
            user_id: number;
            pharmacy_id: number;
            status: ReservationStatus;
          }
        | undefined;
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      const pharm = await tx
        .select()
        .from(pharmacies)
        .where(eq(pharmacies.id, resRow.pharmacy_id))
        .limit(1);
      if (!pharm[0] || pharm[0].managerId !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const transition = canTransitionReservation(resRow.status, 'CONFIRMED', 'PHARMACY_MANAGER');
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const items = await tx
        .select()
        .from(reservationItems)
        .where(eq(reservationItems.reservationId, id));

      const itemIds = items.map((i) => i.id);
      const docs =
        itemIds.length > 0
          ? await tx
              .select()
              .from(prescriptionDocuments)
              .where(
                and(
                  inArray(prescriptionDocuments.reservationItemId, itemIds),
                  eq(prescriptionDocuments.isCurrent, true),
                ),
              )
          : [];

      const docStatusByItem = new Map<number, VerificationStatus>(
        docs.map((d) => [d.reservationItemId, d.verificationStatus as VerificationStatus]),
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

      const updated = await tx
        .update(reservations)
        .set({ status: 'CONFIRMED', confirmedAt: new Date(), updatedAt: new Date() })
        .where(eq(reservations.id, id))
        .returning();

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: resRow.user_id,
          type: 'RESERVATION_CONFIRMED',
          title: 'Reservation Confirmed',
          message: `${pharm[0].name} confirmed your reservation ${resRow.reservation_code}.`,
          referenceType: 'RESERVATION',
          referenceId: resRow.id,
        },
        tx,
      );

      return { status: 200 as const, reservation: updated[0] };
    });
  },

  async rejectReservationAtomic(id: number, managerId: number, reason: string) {
    return db.transaction(async (tx) => {
      const lockRes = await tx.execute(sql`SELECT * FROM reservations WHERE id = ${id} FOR UPDATE`);
      const resRow = lockRes.rows[0] as
        | {
            id: number;
            reservation_code: string;
            user_id: number;
            pharmacy_id: number;
            status: ReservationStatus;
          }
        | undefined;
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      const pharm = await tx
        .select()
        .from(pharmacies)
        .where(eq(pharmacies.id, resRow.pharmacy_id))
        .limit(1);
      if (!pharm[0] || pharm[0].managerId !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const transition = canTransitionReservation(resRow.status, 'REJECTED', 'PHARMACY_MANAGER');
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const items = await tx
        .select()
        .from(reservationItems)
        .where(eq(reservationItems.reservationId, id));
      const sortedItems = [...items].sort((a, b) => a.inventoryId - b.inventoryId);

      for (const item of sortedItems) {
        const invRes = await tx.execute(sql`
          SELECT id, quantity, reserved_quantity FROM pharmacy_inventory WHERE id = ${item.inventoryId} FOR UPDATE
        `);
        const inv = invRes.rows[0] as { id: number; quantity: number; reserved_quantity: number };
        const releaseQty = Math.min(item.quantity, inv.reserved_quantity);
        const newReserved = inv.reserved_quantity - releaseQty;

        await tx
          .update(pharmacyInventory)
          .set({ reservedQuantity: newReserved, updatedAt: new Date() })
          .where(eq(pharmacyInventory.id, inv.id));

        await tx.insert(inventoryLogs).values({
          inventoryId: inv.id,
          pharmacyId: resRow.pharmacy_id,
          medicineId: item.medicineId,
          reservationId: resRow.id,
          actionType: 'RELEASE',
          quantityChange: 0,
          reservedChange: -releaseQty,
          quantityBefore: inv.quantity,
          quantityAfter: inv.quantity,
          reservedBefore: inv.reserved_quantity,
          reservedAfter: newReserved,
          actorRole: 'PHARMACY_MANAGER',
          actorId: managerId,
          notes: `Rejected reservation ${resRow.reservation_code}: ${reason}`,
        });
      }

      const updated = await tx
        .update(reservations)
        .set({ status: 'REJECTED', rejectionReason: reason, updatedAt: new Date() })
        .where(eq(reservations.id, id))
        .returning();

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: resRow.user_id,
          type: 'RESERVATION_REJECTED',
          title: 'Reservation Rejected',
          message: `${pharm[0].name} rejected reservation ${resRow.reservation_code}: ${reason}`,
          referenceType: 'RESERVATION',
          referenceId: resRow.id,
        },
        tx,
      );

      return { status: 200 as const, reservation: updated[0] };
    });
  },

  async markReadyAtomic(id: number, managerId: number) {
    return db.transaction(async (tx) => {
      const lockRes = await tx.execute(sql`SELECT * FROM reservations WHERE id = ${id} FOR UPDATE`);
      const resRow = lockRes.rows[0] as
        | {
            id: number;
            reservation_code: string;
            user_id: number;
            pharmacy_id: number;
            status: ReservationStatus;
          }
        | undefined;
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      const pharm = await tx
        .select()
        .from(pharmacies)
        .where(eq(pharmacies.id, resRow.pharmacy_id))
        .limit(1);
      if (!pharm[0] || pharm[0].managerId !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const transition = canTransitionReservation(
        resRow.status,
        'READY_FOR_PICKUP',
        'PHARMACY_MANAGER',
      );
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const updated = await tx
        .update(reservations)
        .set({ status: 'READY_FOR_PICKUP', readyAt: new Date(), updatedAt: new Date() })
        .where(eq(reservations.id, id))
        .returning();

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: resRow.user_id,
          type: 'READY_FOR_PICKUP',
          title: 'Medicine Ready for Pickup',
          message: `Your reservation ${resRow.reservation_code} is ready for pickup at ${pharm[0].name}.`,
          referenceType: 'RESERVATION',
          referenceId: resRow.id,
        },
        tx,
      );

      return { status: 200 as const, reservation: updated[0] };
    });
  },

  async pickupReservationAtomic(id: number, managerId: number) {
    return db.transaction(async (tx) => {
      const lockRes = await tx.execute(sql`SELECT * FROM reservations WHERE id = ${id} FOR UPDATE`);
      const resRow = lockRes.rows[0] as
        | {
            id: number;
            reservation_code: string;
            user_id: number;
            pharmacy_id: number;
            status: ReservationStatus;
          }
        | undefined;
      if (!resRow) return { status: 404 as const, error: 'Reservation not found' };

      const pharm = await tx
        .select()
        .from(pharmacies)
        .where(eq(pharmacies.id, resRow.pharmacy_id))
        .limit(1);
      if (!pharm[0] || pharm[0].managerId !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const transition = canTransitionReservation(resRow.status, 'PICKED_UP', 'PHARMACY_MANAGER');
      if (!transition.ok) return { status: 409 as const, error: transition.reason! };

      const items = await tx
        .select()
        .from(reservationItems)
        .where(eq(reservationItems.reservationId, id));
      const sortedItems = [...items].sort((a, b) => a.inventoryId - b.inventoryId);

      for (const item of sortedItems) {
        const invRes = await tx.execute(sql`
          SELECT id, quantity, reserved_quantity FROM pharmacy_inventory WHERE id = ${item.inventoryId} FOR UPDATE
        `);
        const inv = invRes.rows[0] as { id: number; quantity: number; reserved_quantity: number };
        const deductQty = item.quantity;
        if (inv.quantity < deductQty || inv.reserved_quantity < deductQty) {
          return {
            status: 409 as const,
            error: 'Inventory invariant mismatch detected during pickup confirmation',
          };
        }
        const newQty = inv.quantity - deductQty;
        const newReserved = inv.reserved_quantity - deductQty;

        await tx
          .update(pharmacyInventory)
          .set({ quantity: newQty, reservedQuantity: newReserved, updatedAt: new Date() })
          .where(eq(pharmacyInventory.id, inv.id));

        await tx.insert(inventoryLogs).values({
          inventoryId: inv.id,
          pharmacyId: resRow.pharmacy_id,
          medicineId: item.medicineId,
          reservationId: resRow.id,
          actionType: 'PICKUP_DEDUCT',
          quantityChange: -deductQty,
          reservedChange: -deductQty,
          quantityBefore: inv.quantity,
          quantityAfter: newQty,
          reservedBefore: inv.reserved_quantity,
          reservedAfter: newReserved,
          actorRole: 'PHARMACY_MANAGER',
          actorId: managerId,
          notes: `Pickup completed for ${resRow.reservation_code}`,
        });
      }

      const updated = await tx
        .update(reservations)
        .set({ status: 'PICKED_UP', pickedUpAt: new Date(), updatedAt: new Date() })
        .where(eq(reservations.id, id))
        .returning();

      await notificationRepository.insert(
        {
          recipientRole: 'CUSTOMER',
          recipientId: resRow.user_id,
          type: 'RESERVATION_PICKED_UP',
          title: 'Pickup Completed',
          message: `Thank you for picking up reservation ${resRow.reservation_code} at ${pharm[0].name}.`,
          referenceType: 'RESERVATION',
          referenceId: resRow.id,
        },
        tx,
      );

      return { status: 200 as const, reservation: updated[0] };
    });
  },

  async expirePendingReservationsAtomic(): Promise<number> {
    return db.transaction(async (tx) => {
      const expiredResResult = await tx.execute(sql`
        SELECT id, reservation_code, user_id, pharmacy_id, status
        FROM reservations
        WHERE status IN ('PENDING', 'CONFIRMED', 'READY_FOR_PICKUP')
          AND expires_at <= NOW()
        ORDER BY id ASC
        FOR UPDATE SKIP LOCKED
      `);

      const expiredRows = expiredResResult.rows as Array<{
        id: number;
        reservation_code: string;
        user_id: number;
        pharmacy_id: number;
        status: string;
      }>;

      if (expiredRows.length === 0) return 0;

      for (const resRow of expiredRows) {
        const items = await tx
          .select()
          .from(reservationItems)
          .where(eq(reservationItems.reservationId, resRow.id));

        const sortedItems = [...items].sort((a, b) => a.inventoryId - b.inventoryId);

        for (const item of sortedItems) {
          const invResult = await tx.execute(sql`
            SELECT id, quantity, reserved_quantity
            FROM pharmacy_inventory
            WHERE id = ${item.inventoryId}
            FOR UPDATE
          `);
          const inv = invResult.rows[0] as
            | { id: number; quantity: number; reserved_quantity: number }
            | undefined;

          if (inv) {
            const releaseQty = Math.min(item.quantity, inv.reserved_quantity);
            const newReserved = inv.reserved_quantity - releaseQty;

            await tx
              .update(pharmacyInventory)
              .set({ reservedQuantity: newReserved, updatedAt: new Date() })
              .where(eq(pharmacyInventory.id, inv.id));

            await tx.insert(inventoryLogs).values({
              inventoryId: inv.id,
              pharmacyId: resRow.pharmacy_id,
              medicineId: item.medicineId,
              reservationId: resRow.id,
              actionType: 'EXPIRE_RELEASE',
              quantityChange: 0,
              reservedChange: -releaseQty,
              quantityBefore: inv.quantity,
              quantityAfter: inv.quantity,
              reservedBefore: inv.reserved_quantity,
              reservedAfter: newReserved,
              actorRole: 'SYSTEM',
              actorId: null,
              notes: `Automatic expiration release for ${resRow.reservation_code}`,
            });
          }
        }

        await tx
          .update(reservations)
          .set({
            status: 'EXPIRED',
            expiredAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(reservations.id, resRow.id));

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
          tx,
        );

        const pharmRows = await tx
          .select({ managerId: pharmacies.managerId, name: pharmacies.name })
          .from(pharmacies)
          .where(eq(pharmacies.id, resRow.pharmacy_id))
          .limit(1);

        if (pharmRows[0]) {
          await notificationRepository.insert(
            {
              recipientRole: 'PHARMACY_MANAGER',
              recipientId: pharmRows[0].managerId,
              type: 'RESERVATION_EXPIRED',
              title: 'Reservation Expired',
              message: `Reservation ${resRow.reservation_code} at ${pharmRows[0].name} expired and reserved stock was released.`,
              referenceType: 'RESERVATION',
              referenceId: resRow.id,
            },
            tx,
          );
        }
      }

      return expiredRows.length;
    });
  },
};
