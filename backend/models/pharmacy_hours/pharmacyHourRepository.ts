import { asc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { pharmacyHours } from '../../db/schema.ts';

export interface PharmacyHourInput {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export const pharmacyHourRepository = {
  async listAll() {
    return db.select().from(pharmacyHours).orderBy(asc(pharmacyHours.dayOfWeek));
  },

  async listByPharmacyId(pharmacyId: number) {
    return db
      .select()
      .from(pharmacyHours)
      .where(eq(pharmacyHours.pharmacyId, pharmacyId))
      .orderBy(asc(pharmacyHours.dayOfWeek));
  },

  async upsertHours(pharmacyId: number, hours: PharmacyHourInput[]) {
    await db.transaction(async (tx) => {
      for (const h of hours) {
        await tx
          .insert(pharmacyHours)
          .values({
            pharmacyId,
            dayOfWeek: h.dayOfWeek,
            openTime: h.openTime,
            closeTime: h.closeTime,
            isClosed: h.isClosed,
          })
          .onConflictDoUpdate({
            target: [pharmacyHours.pharmacyId, pharmacyHours.dayOfWeek],
            set: {
              openTime: h.openTime,
              closeTime: h.closeTime,
              isClosed: h.isClosed,
            },
          });
      }
    });

    return this.listByPharmacyId(pharmacyId);
  },
};
