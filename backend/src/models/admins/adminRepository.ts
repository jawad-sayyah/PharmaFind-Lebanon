import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  admins,
  inventoryLogs,
  medicines,
  pharmacies,
  pharmacyInventory,
  pharmacyManagers,
  reservations,
  users,
} from '../../db/schema.ts';

export const adminRepository = {
  async findByEmail(email: string) {
    const lower = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(admins)
      .where(sql`LOWER(${admins.email}) = ${lower}`)
      .limit(1);
    return rows[0] ?? null;
  },

  async findById(id: number) {
    const rows = await db.select().from(admins).where(eq(admins.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async linkFirebaseUid(id: number, uid: string) {
    await db.update(admins).set({ firebaseUid: uid }).where(eq(admins.id, id));
  },

  async upsertByEmail(email: string, uid: string, fullName: string) {
    const inserted = await db
      .insert(admins)
      .values({ firebaseUid: uid, email, fullName, isActive: true })
      .onConflictDoUpdate({ target: admins.email, set: { firebaseUid: uid } })
      .returning();
    return inserted[0];
  },

  async create(data: { email: string; fullName: string; passwordHash: string }) {
    const inserted = await db
      .insert(admins)
      .values({
        email: data.email,
        fullName: data.fullName,
        passwordHash: data.passwordHash,
        isActive: true,
      })
      .returning();
    return inserted[0];
  },

  async listAll() {
    return db.select().from(admins);
  },

  async listAllPharmaciesWithManager() {
    const rows = await db
      .select({
        pharmacy: pharmacies,
        managerName: pharmacyManagers.fullName,
        managerEmail: pharmacyManagers.email,
        managerPhone: pharmacyManagers.phone,
      })
      .from(pharmacies)
      .innerJoin(pharmacyManagers, eq(pharmacies.managerId, pharmacyManagers.id))
      .orderBy(desc(pharmacies.createdAt));

    return rows.map((r) => ({
      ...r.pharmacy,
      managerName: r.managerName,
      managerEmail: r.managerEmail,
      managerPhone: r.managerPhone,
    }));
  },

  async getReportsData() {
    const [
      userCounts,
      managerCounts,
      pharmacyCounts,
      medicineCounts,
      reservationCounts,
      recentLogs,
      invAgg,
    ] = await Promise.all([
      db.select({ total: sql<number>`count(*)::int` }).from(users),
      db.select({ total: sql<number>`count(*)::int` }).from(pharmacyManagers),
      db
        .select({
          approvalStatus: pharmacies.approvalStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(pharmacies)
        .groupBy(pharmacies.approvalStatus),
      db.select({ total: sql<number>`count(*)::int` }).from(medicines),
      db
        .select({
          status: reservations.status,
          count: sql<number>`count(*)::int`,
        })
        .from(reservations)
        .groupBy(reservations.status),
      db
        .select({
          id: inventoryLogs.id,
          actionType: inventoryLogs.actionType,
          quantityChange: inventoryLogs.quantityChange,
          reservedChange: inventoryLogs.reservedChange,
          actorRole: inventoryLogs.actorRole,
          notes: inventoryLogs.notes,
          createdAt: inventoryLogs.createdAt,
          pharmacyName: pharmacies.name,
          brandName: medicines.brandName,
        })
        .from(inventoryLogs)
        .innerJoin(pharmacies, eq(inventoryLogs.pharmacyId, pharmacies.id))
        .innerJoin(medicines, eq(inventoryLogs.medicineId, medicines.id))
        .orderBy(desc(inventoryLogs.createdAt))
        .limit(40),
      db
        .select({
          totalListings: sql<number>`count(*)::int`,
          totalPhysicalUnits: sql<number>`coalesce(sum(${pharmacyInventory.quantity}), 0)::int`,
          totalReservedUnits: sql<number>`coalesce(sum(${pharmacyInventory.reservedQuantity}), 0)::int`,
        })
        .from(pharmacyInventory),
    ]);

    return {
      summary: {
        totalCustomers: userCounts[0]?.total ?? 0,
        totalManagers: managerCounts[0]?.total ?? 0,
        totalMedicines: medicineCounts[0]?.total ?? 0,
        pharmaciesByStatus: pharmacyCounts,
        reservationsByStatus: reservationCounts,
        inventory: invAgg[0] ?? {
          totalListings: 0,
          totalPhysicalUnits: 0,
          totalReservedUnits: 0,
        },
      },
      recentActivity: recentLogs,
    };
  },
};
