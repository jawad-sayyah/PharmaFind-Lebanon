import { and, asc, eq, ilike, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  medicineCategories,
  medicines,
  pharmacies,
  pharmacyInventory,
} from '../../db/schema.ts';

export const medicineRepository = {
  async listWithCategory(filters: {
    includeInactive: boolean;
    q?: string;
    categoryId?: number | null;
    dosageForm?: string;
    strength?: string;
    docReq?: string;
  }) {
    const conditions = [];
    if (!filters.includeInactive) {
      conditions.push(eq(medicines.isActive, true));
    }
    if (filters.q) {
      const pattern = `%${filters.q}%`;
      conditions.push(
        or(
          ilike(medicines.brandName, pattern),
          ilike(medicines.genericName, pattern),
          ilike(medicines.strength, pattern),
          ilike(medicines.manufacturer, pattern),
        )!,
      );
    }
    if (filters.categoryId && Number.isInteger(filters.categoryId)) {
      conditions.push(eq(medicines.categoryId, filters.categoryId));
    }
    if (filters.dosageForm) {
      conditions.push(ilike(medicines.dosageForm, `%${filters.dosageForm}%`));
    }
    if (filters.strength) {
      conditions.push(ilike(medicines.strength, `%${filters.strength}%`));
    }
    if (filters.docReq && ['NONE', 'PRESCRIPTION', 'CONTROLLED_AUTH'].includes(filters.docReq)) {
      conditions.push(eq(medicines.documentRequirement, filters.docReq));
    }

    return db
      .select({
        id: medicines.id,
        categoryId: medicines.categoryId,
        categoryName: medicineCategories.name,
        brandName: medicines.brandName,
        genericName: medicines.genericName,
        strength: medicines.strength,
        dosageForm: medicines.dosageForm,
        manufacturer: medicines.manufacturer,
        description: medicines.description,
        documentRequirement: medicines.documentRequirement,
        isActive: medicines.isActive,
        createdAt: medicines.createdAt,
      })
      .from(medicines)
      .innerJoin(medicineCategories, eq(medicines.categoryId, medicineCategories.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(medicines.brandName));
  },

  async listApprovedActiveInventorySummaries() {
    return db
      .select({
        medicineId: pharmacyInventory.medicineId,
        pharmacyId: pharmacyInventory.pharmacyId,
        unitPrice: pharmacyInventory.unitPrice,
        quantity: pharmacyInventory.quantity,
        reservedQuantity: pharmacyInventory.reservedQuantity,
        isAvailable: pharmacyInventory.isAvailable,
      })
      .from(pharmacyInventory)
      .innerJoin(pharmacies, eq(pharmacyInventory.pharmacyId, pharmacies.id))
      .where(
        and(
          eq(pharmacies.approvalStatus, 'APPROVED'),
          eq(pharmacies.isActive, true),
          eq(pharmacyInventory.isAvailable, true),
        ),
      );
  },

  async findWithCategoryById(id: number) {
    const rows = await db
      .select({
        id: medicines.id,
        categoryId: medicines.categoryId,
        categoryName: medicineCategories.name,
        brandName: medicines.brandName,
        genericName: medicines.genericName,
        strength: medicines.strength,
        dosageForm: medicines.dosageForm,
        manufacturer: medicines.manufacturer,
        description: medicines.description,
        documentRequirement: medicines.documentRequirement,
        isActive: medicines.isActive,
      })
      .from(medicines)
      .innerJoin(medicineCategories, eq(medicines.categoryId, medicineCategories.id))
      .where(eq(medicines.id, id))
      .limit(1);
    return rows[0] ?? null;
  },

  async listApprovedOffersForMedicine(medicineId: number) {
    return db
      .select({
        inventoryId: pharmacyInventory.id,
        pharmacyId: pharmacies.id,
        pharmacyName: pharmacies.name,
        governorate: pharmacies.governorate,
        city: pharmacies.city,
        address: pharmacies.address,
        phone: pharmacies.phone,
        latitude: pharmacies.latitude,
        longitude: pharmacies.longitude,
        quantity: pharmacyInventory.quantity,
        reservedQuantity: pharmacyInventory.reservedQuantity,
        unitPrice: pharmacyInventory.unitPrice,
        isAvailable: pharmacyInventory.isAvailable,
        updatedAt: pharmacyInventory.updatedAt,
      })
      .from(pharmacyInventory)
      .innerJoin(pharmacies, eq(pharmacyInventory.pharmacyId, pharmacies.id))
      .where(
        and(
          eq(pharmacyInventory.medicineId, medicineId),
          eq(pharmacies.approvalStatus, 'APPROVED'),
          eq(pharmacies.isActive, true),
          eq(pharmacyInventory.isAvailable, true),
        ),
      )
      .orderBy(asc(pharmacyInventory.unitPrice));
  },

  async findById(id: number) {
    const rows = await db.select().from(medicines).where(eq(medicines.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async create(data: {
    categoryId: number;
    brandName: string;
    genericName: string;
    strength: string;
    dosageForm: string;
    manufacturer: string;
    description: string | null;
    documentRequirement: 'NONE' | 'PRESCRIPTION' | 'CONTROLLED_AUTH';
    isActive: boolean;
  }) {
    const created = await db.insert(medicines).values(data).returning();
    return created[0];
  },

  async update(
    id: number,
    data: {
      categoryId: number;
      brandName: string;
      genericName: string;
      strength: string;
      dosageForm: string;
      manufacturer: string;
      description: string | null;
      documentRequirement: string;
      isActive: boolean;
    },
  ) {
    const updated = await db
      .update(medicines)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(medicines.id, id))
      .returning();
    return updated[0] ?? null;
  },
};
