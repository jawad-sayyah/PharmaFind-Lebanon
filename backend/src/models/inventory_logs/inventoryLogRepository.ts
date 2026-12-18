import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { inventoryLogs, medicines } from '../../db/schema.ts';

export const inventoryLogRepository = {
  async listByInventoryId(inventoryId: number) {
    return db
      .select()
      .from(inventoryLogs)
      .where(eq(inventoryLogs.inventoryId, inventoryId))
      .orderBy(desc(inventoryLogs.createdAt))
      .limit(100);
  },

  async listByPharmacyId(pharmacyId: number) {
    return db
      .select({
        id: inventoryLogs.id,
        inventoryId: inventoryLogs.inventoryId,
        pharmacyId: inventoryLogs.pharmacyId,
        medicineId: inventoryLogs.medicineId,
        reservationId: inventoryLogs.reservationId,
        actionType: inventoryLogs.actionType,
        quantityChange: inventoryLogs.quantityChange,
        reservedChange: inventoryLogs.reservedChange,
        quantityBefore: inventoryLogs.quantityBefore,
        quantityAfter: inventoryLogs.quantityAfter,
        reservedBefore: inventoryLogs.reservedBefore,
        reservedAfter: inventoryLogs.reservedAfter,
        actorRole: inventoryLogs.actorRole,
        notes: inventoryLogs.notes,
        createdAt: inventoryLogs.createdAt,
        brandName: medicines.brandName,
        strength: medicines.strength,
      })
      .from(inventoryLogs)
      .innerJoin(medicines, eq(inventoryLogs.medicineId, medicines.id))
      .where(eq(inventoryLogs.pharmacyId, pharmacyId))
      .orderBy(desc(inventoryLogs.createdAt))
      .limit(150);
  },
};
