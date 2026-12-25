import { pool } from '../../db/index.ts';
import { mapInventoryLog } from '../../db/schema.ts';

export const inventoryLogRepository = {
  async listByInventoryId(inventoryId: number) {
    const res = await pool.query(
      `SELECT *
       FROM inventory_logs
       WHERE inventory_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [inventoryId],
    );
    return res.rows.map(mapInventoryLog);
  },

  async listByPharmacyId(pharmacyId: number) {
    const res = await pool.query<{
      id: number;
      inventoryId: number;
      pharmacyId: number;
      medicineId: number;
      reservationId: number | null;
      actionType: string;
      quantityChange: number;
      reservedChange: number;
      quantityBefore: number;
      quantityAfter: number;
      reservedBefore: number;
      reservedAfter: number;
      actorRole: string;
      notes: string | null;
      createdAt: Date;
      brandName: string;
      strength: string;
    }>(
      `SELECT
         il.id,
         il.inventory_id AS "inventoryId",
         il.pharmacy_id AS "pharmacyId",
         il.medicine_id AS "medicineId",
         il.reservation_id AS "reservationId",
         il.action_type AS "actionType",
         il.quantity_change AS "quantityChange",
         il.reserved_change AS "reservedChange",
         il.quantity_before AS "quantityBefore",
         il.quantity_after AS "quantityAfter",
         il.reserved_before AS "reservedBefore",
         il.reserved_after AS "reservedAfter",
         il.actor_role AS "actorRole",
         il.notes,
         il.created_at AS "createdAt",
         m.brand_name AS "brandName",
         m.strength
       FROM inventory_logs il
       INNER JOIN medicines m ON il.medicine_id = m.id
       WHERE il.pharmacy_id = $1
       ORDER BY il.created_at DESC
       LIMIT 150`,
      [pharmacyId],
    );
    return res.rows;
  },
};
