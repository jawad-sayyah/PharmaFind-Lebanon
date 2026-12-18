import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { users } from '../../db/schema.ts';

export const userRepository = {
  async findByEmail(email: string) {
    const lower = email.trim().toLowerCase();
    const rows = await db.select().from(users).where(sql`LOWER(${users.email}) = ${lower}`).limit(1);
    return rows[0] ?? null;
  },

  async findById(id: number) {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async findByEmailOrFirebaseUid(email: string, uid: string) {
    const lower = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(users)
      .where(sql`LOWER(${users.email}) = ${lower} OR ${users.firebaseUid} = ${uid}`)
      .limit(1);
    return rows[0] ?? null;
  },

  async linkFirebaseUid(id: number, uid: string) {
    await db.update(users).set({ firebaseUid: uid }).where(eq(users.id, id));
  },

  async create(data: {
    firebaseUid?: string | null;
    email: string;
    passwordHash?: string | null;
    fullName: string;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
  }) {
    const created = await db
      .insert(users)
      .values({
        firebaseUid: data.firebaseUid ?? null,
        email: data.email,
        passwordHash: data.passwordHash ?? null,
        fullName: data.fullName,
        phone: data.phone ?? null,
        address: data.address ?? null,
        city: data.city ?? null,
        isActive: true,
      })
      .returning();
    return created[0];
  },

  async updateProfile(
    id: number,
    data: { fullName: string; phone: string | null; address: string | null; city: string | null },
  ) {
    const updated = await db
      .update(users)
      .set({
        fullName: data.fullName,
        phone: data.phone,
        address: data.address,
        city: data.city,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return updated[0] ?? null;
  },

  async listAccounts() {
    return db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        city: users.city,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
  },

  async setActiveStatus(id: number, isActive: boolean) {
    const updated = await db
      .update(users)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({ id: users.id, isActive: users.isActive });
    return updated[0] ?? null;
  },
};
