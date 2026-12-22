import { pool } from '../../db/index.ts';

export const reservationItemRepository = {
  async listByReservationId(reservationId: number) {
    const res = await pool.query<{
      id: number;
      reservationId: number;
      inventoryId: number;
      medicineId: number;
      quantity: number;
      unitPrice: string;
      requiresDocument: boolean;
      documentRequirement: string;
      brandName: string;
      genericName: string;
      strength: string;
      dosageForm: string;
      createdAt: Date;
    }>(
      `SELECT
         ri.id,
         ri.reservation_id AS "reservationId",
         ri.inventory_id AS "inventoryId",
         ri.medicine_id AS "medicineId",
         ri.quantity,
         ri.unit_price AS "unitPrice",
         ri.requires_document AS "requiresDocument",
         ri.document_requirement AS "documentRequirement",
         m.brand_name AS "brandName",
         m.generic_name AS "genericName",
         m.strength,
         m.dosage_form AS "dosageForm",
         ri.created_at AS "createdAt"
       FROM reservation_items ri
       INNER JOIN medicines m ON ri.medicine_id = m.id
       WHERE ri.reservation_id = $1`,
      [reservationId],
    );
    return res.rows;
  },
};
