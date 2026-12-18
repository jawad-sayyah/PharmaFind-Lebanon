import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { pharmacies, pharmacyManagers } from '../../db/schema.ts';

export const pharmacyManagerRepository = {
  async findByEmail(email: string) {
    const lower = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(pharmacyManagers)
      .where(sql`LOWER(${pharmacyManagers.email}) = ${lower}`)
      .limit(1);
    return rows[0] ?? null;
  },

  async findById(id: number) {
    const rows = await db
      .select()
      .from(pharmacyManagers)
      .where(eq(pharmacyManagers.id, id))
      .limit(1);
    return rows[0] ?? null;
  },

  async linkFirebaseUid(id: number, uid: string) {
    await db.update(pharmacyManagers).set({ firebaseUid: uid }).where(eq(pharmacyManagers.id, id));
  },

  async create(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone: string;
    licenseNumber: string;
  }) {
    const created = await db
      .insert(pharmacyManagers)
      .values({
        email: data.email,
        passwordHash: data.passwordHash,
        fullName: data.fullName,
        phone: data.phone,
        licenseNumber: data.licenseNumber,
        isActive: true,
      })
      .returning();
    return created[0];
  },

  async updateProfile(
    id: number,
    data: { fullName: string; phone: string; licenseNumber: string },
  ) {
    const updated = await db
      .update(pharmacyManagers)
      .set({
        fullName: data.fullName,
        phone: data.phone,
        licenseNumber: data.licenseNumber,
        updatedAt: new Date(),
      })
      .where(eq(pharmacyManagers.id, id))
      .returning();
    return updated[0] ?? null;
  },

  async findOwnedPharmacies(managerId: number) {
    return db.select().from(pharmacies).where(eq(pharmacies.managerId, managerId));
  },

  async listAccounts() {
    return db
      .select({
        id: pharmacyManagers.id,
        email: pharmacyManagers.email,
        fullName: pharmacyManagers.fullName,
        phone: pharmacyManagers.phone,
        licenseNumber: pharmacyManagers.licenseNumber,
        isActive: pharmacyManagers.isActive,
        createdAt: pharmacyManagers.createdAt,
      })
      .from(pharmacyManagers)
      .orderBy(desc(pharmacyManagers.createdAt));
  },

  async setActiveStatus(id: number, isActive: boolean) {
    const updated = await db
      .update(pharmacyManagers)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(pharmacyManagers.id, id))
      .returning({ id: pharmacyManagers.id, isActive: pharmacyManagers.isActive });
    return updated[0] ?? null;
  },
};
