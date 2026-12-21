import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  inventoryLogs,
  medicineCategories,
  medicines,
  pharmacies,
  pharmacyInventory,
} from '../../db/schema.ts';

export const pharmacyInventoryRepository = {
  async findPharmacyById(pharmacyId: number) {
    const rows = await db.select().from(pharmacies).where(eq(pharmacies.id, pharmacyId)).limit(1);
    return rows[0] ?? null;
  },

  async listManagerPharmacies(managerId: number) {
    return db.select().from(pharmacies).where(eq(pharmacies.managerId, managerId));
  },

  async listByPharmacy(pharmacyId: number, onlyPublicActive: boolean) {
    const conditions = [eq(pharmacyInventory.pharmacyId, pharmacyId)];
    if (onlyPublicActive) {
      conditions.push(eq(pharmacyInventory.isAvailable, true));
      conditions.push(eq(medicines.isActive, true));
    }

    return db
      .select({
        id: pharmacyInventory.id,
        pharmacyId: pharmacyInventory.pharmacyId,
        medicineId: pharmacyInventory.medicineId,
        quantity: pharmacyInventory.quantity,
        reservedQuantity: pharmacyInventory.reservedQuantity,
        unitPrice: pharmacyInventory.unitPrice,
        isAvailable: pharmacyInventory.isAvailable,
        updatedAt: pharmacyInventory.updatedAt,
        brandName: medicines.brandName,
        genericName: medicines.genericName,
        strength: medicines.strength,
        dosageForm: medicines.dosageForm,
        manufacturer: medicines.manufacturer,
        documentRequirement: medicines.documentRequirement,
        categoryName: medicineCategories.name,
      })
      .from(pharmacyInventory)
      .innerJoin(medicines, eq(pharmacyInventory.medicineId, medicines.id))
      .innerJoin(medicineCategories, eq(medicines.categoryId, medicineCategories.id))
      .where(and(...conditions))
      .orderBy(asc(medicines.brandName));
  },

  async findMedicineById(medicineId: number) {
    const rows = await db.select().from(medicines).where(eq(medicines.id, medicineId)).limit(1);
    return rows[0] ?? null;
  },

  async findExistingListing(pharmacyId: number, medicineId: number) {
    const rows = await db
      .select()
      .from(pharmacyInventory)
      .where(
        and(
          eq(pharmacyInventory.pharmacyId, pharmacyId),
          eq(pharmacyInventory.medicineId, medicineId),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  },

  async findById(id: number) {
    const rows = await db
      .select()
      .from(pharmacyInventory)
      .where(eq(pharmacyInventory.id, id))
      .limit(1);
    return rows[0] ?? null;
  },

  async createWithLog(data: {
    pharmacyId: number;
    medicineId: number;
    quantity: number;
    unitPrice: string;
    isAvailable: boolean;
    actorId: number;
  }) {
    return db.transaction(async (tx) => {
      const inserted = await tx
        .insert(pharmacyInventory)
        .values({
          pharmacyId: data.pharmacyId,
          medicineId: data.medicineId,
          quantity: data.quantity,
          reservedQuantity: 0,
          unitPrice: data.unitPrice,
          isAvailable: data.isAvailable,
        })
        .returning();
      const inv = inserted[0];

      await tx.insert(inventoryLogs).values({
        inventoryId: inv.id,
        pharmacyId: inv.pharmacyId,
        medicineId: inv.medicineId,
        actionType: 'STOCK_IN',
        quantityChange: inv.quantity,
        reservedChange: 0,
        quantityBefore: 0,
        quantityAfter: inv.quantity,
        reservedBefore: 0,
        reservedAfter: 0,
        actorRole: 'PHARMACY_MANAGER',
        actorId: data.actorId,
        notes: 'Initial stock listing added',
      });

      return inv;
    });
  },

  async updateWithLog(
    id: number,
    managerId: number,
    updates: {
      quantity?: number;
      unitPrice?: string;
      isAvailable?: boolean;
      notes?: string;
    },
  ) {
    return db.transaction(async (tx) => {
      const invRows = await tx
        .select()
        .from(pharmacyInventory)
        .where(eq(pharmacyInventory.id, id))
        .limit(1);
      const inv = invRows[0];
      if (!inv) return { status: 404 as const, error: 'Inventory listing not found' };

      const pharmRows = await tx
        .select()
        .from(pharmacies)
        .where(eq(pharmacies.id, inv.pharmacyId))
        .limit(1);
      if (!pharmRows[0] || pharmRows[0].managerId !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const nextQty = updates.quantity ?? inv.quantity;
      if (nextQty < inv.reservedQuantity) {
        return {
          status: 400 as const,
          error: `Physical stock (${nextQty}) cannot be reduced below active reserved quantity (${inv.reservedQuantity})`,
        };
      }

      const updated = await tx
        .update(pharmacyInventory)
        .set({
          quantity: nextQty,
          unitPrice: updates.unitPrice ?? inv.unitPrice,
          isAvailable: updates.isAvailable ?? inv.isAvailable,
          updatedAt: new Date(),
        })
        .where(eq(pharmacyInventory.id, id))
        .returning();

      if (nextQty !== inv.quantity) {
        await tx.insert(inventoryLogs).values({
          inventoryId: inv.id,
          pharmacyId: inv.pharmacyId,
          medicineId: inv.medicineId,
          actionType: 'STOCK_ADJUST',
          quantityChange: nextQty - inv.quantity,
          reservedChange: 0,
          quantityBefore: inv.quantity,
          quantityAfter: nextQty,
          reservedBefore: inv.reservedQuantity,
          reservedAfter: inv.reservedQuantity,
          actorRole: 'PHARMACY_MANAGER',
          actorId: managerId,
          notes: updates.notes || 'Manual stock adjustment',
        });
      }

      return { status: 200 as const, item: updated[0] };
    });
  },
};
