import { asc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { medicineCategories } from '../../db/schema.ts';

export const medicineCategoryRepository = {
  async list(includeInactive: boolean) {
    return db
      .select()
      .from(medicineCategories)
      .where(includeInactive ? undefined : eq(medicineCategories.isActive, true))
      .orderBy(asc(medicineCategories.name));
  },

  async findById(id: number) {
    const rows = await db
      .select()
      .from(medicineCategories)
      .where(eq(medicineCategories.id, id))
      .limit(1);
    return rows[0] ?? null;
  },

  async create(data: { name: string; description: string | null; isActive: boolean }) {
    const created = await db.insert(medicineCategories).values(data).returning();
    return created[0];
  },

  async update(
    id: number,
    data: { name: string; description: string | null; isActive: boolean },
  ) {
    const updated = await db
      .update(medicineCategories)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(medicineCategories.id, id))
      .returning();
    return updated[0] ?? null;
  },
};
