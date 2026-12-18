import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { medicines, reservationItems } from '../../db/schema.ts';

export const reservationItemRepository = {
  async listByReservationId(reservationId: number) {
    return db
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
        createdAt: reservationItems.createdAt,
      })
      .from(reservationItems)
      .innerJoin(medicines, eq(reservationItems.medicineId, medicines.id))
      .where(eq(reservationItems.reservationId, reservationId));
  },
};
