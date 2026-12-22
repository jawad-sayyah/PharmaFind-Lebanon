import { pool, withTransaction } from '../../db/index.ts';
import { mapPharmacyHour } from '../../db/schema.ts';

export interface PharmacyHourInput {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export const pharmacyHourRepository = {
  async listAll() {
    const res = await pool.query('SELECT * FROM pharmacy_hours ORDER BY day_of_week ASC');
    return res.rows.map(mapPharmacyHour);
  },

  async listByPharmacyId(pharmacyId: number) {
    const res = await pool.query(
      'SELECT * FROM pharmacy_hours WHERE pharmacy_id = $1 ORDER BY day_of_week ASC',
      [pharmacyId],
    );
    return res.rows.map(mapPharmacyHour);
  },

  async upsertHours(pharmacyId: number, hours: PharmacyHourInput[]) {
    await withTransaction(async (client) => {
      for (const h of hours) {
        await client.query(
          `INSERT INTO pharmacy_hours (pharmacy_id, day_of_week, open_time, close_time, is_closed)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (pharmacy_id, day_of_week)
           DO UPDATE SET
             open_time = EXCLUDED.open_time,
             close_time = EXCLUDED.close_time,
             is_closed = EXCLUDED.is_closed`,
          [pharmacyId, h.dayOfWeek, h.openTime, h.closeTime, h.isClosed],
        );
      }
    });

    return this.listByPharmacyId(pharmacyId);
  },
};
