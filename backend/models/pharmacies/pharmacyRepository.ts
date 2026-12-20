import { and, asc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { pharmacies, pharmacyHours, pharmacyInventory } from '../../db/schema.ts';
import type { PharmacyHourInput } from '../pharmacy_hours/pharmacyHourRepository.ts';

export const pharmacyRepository = {
  async listPharmacies(filters: {
    managerId?: number;
    includeAll?: boolean;
    search?: string;
    city?: string;
    governorate?: string;
  }) {
    const conditions = [];
    if (filters.managerId !== undefined) {
      conditions.push(eq(pharmacies.managerId, filters.managerId));
    } else if (!filters.includeAll) {
      conditions.push(eq(pharmacies.approvalStatus, 'APPROVED'));
      conditions.push(eq(pharmacies.isActive, true));
    }

    if (filters.search) {
      const pattern = `%${filters.search}%`;
      conditions.push(
        or(
          ilike(pharmacies.name, pattern),
          ilike(pharmacies.city, pattern),
          ilike(pharmacies.address, pattern),
        )!,
      );
    }
    if (filters.city) {
      conditions.push(ilike(pharmacies.city, `%${filters.city}%`));
    }
    if (filters.governorate) {
      conditions.push(ilike(pharmacies.governorate, `%${filters.governorate}%`));
    }

    return db
      .select()
      .from(pharmacies)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(pharmacies.name));
  },

  async listInStockByMedicine(medicineId: number) {
    return db
      .select()
      .from(pharmacyInventory)
      .where(
        and(
          eq(pharmacyInventory.medicineId, medicineId),
          eq(pharmacyInventory.isAvailable, true),
          sql`(${pharmacyInventory.quantity} - ${pharmacyInventory.reservedQuantity}) > 0`,
        ),
      );
  },

  async findById(id: number) {
    const rows = await db.select().from(pharmacies).where(eq(pharmacies.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async findByLicense(licenseNumber: string) {
    const rows = await db
      .select({ id: pharmacies.id })
      .from(pharmacies)
      .where(eq(pharmacies.licenseNumber, licenseNumber))
      .limit(1);
    return rows[0] ?? null;
  },

  async createWithDefaultHours(
    data: {
      managerId: number;
      name: string;
      licenseNumber: string;
      phone: string;
      email: string | null;
      governorate: string;
      city: string;
      address: string;
      latitude: number;
      longitude: number;
    },
    defaultHours: PharmacyHourInput[],
  ) {
    return db.transaction(async (tx) => {
      const inserted = await tx
        .insert(pharmacies)
        .values({
          ...data,
          approvalStatus: 'PENDING',
          isActive: true,
        })
        .returning();
      const pharmacy = inserted[0];

      await tx.insert(pharmacyHours).values(
        defaultHours.map((h) => ({
          pharmacyId: pharmacy.id,
          ...h,
        })),
      );

      return pharmacy;
    });
  },

  async updateProfile(
    id: number,
    data: {
      name: string;
      phone: string;
      email: string | null;
      governorate: string;
      city: string;
      address: string;
      latitude: number;
      longitude: number;
    },
  ) {
    const updated = await db
      .update(pharmacies)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(pharmacies.id, id))
      .returning();
    return updated[0] ?? null;
  },

  async updateModerationStatus(
    id: number,
    data: {
      approvalStatus: 'APPROVED' | 'REJECTED' | 'SUSPENDED';
      isActive?: boolean;
      rejectionReason: string | null;
      reviewedBy: number;
    },
  ) {
    const updated = await db
      .update(pharmacies)
      .set({
        approvalStatus: data.approvalStatus,
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        rejectionReason: data.rejectionReason,
        reviewedBy: data.reviewedBy,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(pharmacies.id, id))
      .returning();
    return updated[0] ?? null;
  },
};
