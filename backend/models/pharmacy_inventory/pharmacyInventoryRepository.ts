import { pool, withTransaction } from '../../db/index.ts';
import { mapMedicine, mapPharmacy, mapPharmacyInventory } from '../../db/schema.ts';

export const pharmacyInventoryRepository = {
  async findPharmacyById(pharmacyId: number) {
    const res = await pool.query('SELECT * FROM pharmacies WHERE id = $1 LIMIT 1', [pharmacyId]);
    return res.rows[0] ? mapPharmacy(res.rows[0]) : null;
  },

  async listManagerPharmacies(managerId: number) {
    const res = await pool.query('SELECT * FROM pharmacies WHERE manager_id = $1', [managerId]);
    return res.rows.map(mapPharmacy);
  },

  async listByPharmacy(pharmacyId: number, onlyPublicActive: boolean) {
    const conditions = ['pi.pharmacy_id = $1'];
    if (onlyPublicActive) {
      conditions.push('pi.is_available = true');
      conditions.push('m.is_active = true');
    }

    const res = await pool.query<{
      id: number;
      pharmacyId: number;
      medicineId: number;
      quantity: number;
      reservedQuantity: number;
      unitPrice: string;
      isAvailable: boolean;
      updatedAt: Date;
      brandName: string;
      genericName: string;
      strength: string;
      dosageForm: string;
      manufacturer: string;
      documentRequirement: string;
      categoryName: string;
    }>(
      `SELECT
         pi.id,
         pi.pharmacy_id AS "pharmacyId",
         pi.medicine_id AS "medicineId",
         pi.quantity,
         pi.reserved_quantity AS "reservedQuantity",
         pi.unit_price AS "unitPrice",
         pi.is_available AS "isAvailable",
         pi.updated_at AS "updatedAt",
         m.brand_name AS "brandName",
         m.generic_name AS "genericName",
         m.strength,
         m.dosage_form AS "dosageForm",
         m.manufacturer,
         m.document_requirement AS "documentRequirement",
         mc.name AS "categoryName"
       FROM pharmacy_inventory pi
       INNER JOIN medicines m ON pi.medicine_id = m.id
       INNER JOIN medicine_categories mc ON m.category_id = mc.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY m.brand_name ASC`,
      [pharmacyId],
    );
    return res.rows;
  },

  async findMedicineById(medicineId: number) {
    const res = await pool.query('SELECT * FROM medicines WHERE id = $1 LIMIT 1', [medicineId]);
    return res.rows[0] ? mapMedicine(res.rows[0]) : null;
  },

  async findExistingListing(pharmacyId: number, medicineId: number) {
    const res = await pool.query(
      `SELECT *
       FROM pharmacy_inventory
       WHERE pharmacy_id = $1 AND medicine_id = $2
       LIMIT 1`,
      [pharmacyId, medicineId],
    );
    return res.rows[0] ? mapPharmacyInventory(res.rows[0]) : null;
  },

  async findById(id: number) {
    const res = await pool.query(
      'SELECT * FROM pharmacy_inventory WHERE id = $1 LIMIT 1',
      [id],
    );
    return res.rows[0] ? mapPharmacyInventory(res.rows[0]) : null;
  },

  async createWithLog(data: {
    pharmacyId: number;
    medicineId: number;
    quantity: number;
    unitPrice: string;
    isAvailable: boolean;
    actorId: number;
  }) {
    return withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO pharmacy_inventory (
           pharmacy_id, medicine_id, quantity, reserved_quantity, unit_price, is_available
         )
         VALUES ($1, $2, $3, 0, $4, $5)
         RETURNING *`,
        [data.pharmacyId, data.medicineId, data.quantity, data.unitPrice, data.isAvailable],
      );
      const inv = mapPharmacyInventory(inserted.rows[0]);

      await client.query(
        `INSERT INTO inventory_logs (
           inventory_id, pharmacy_id, medicine_id, action_type,
           quantity_change, reserved_change, quantity_before, quantity_after,
           reserved_before, reserved_after, actor_role, actor_id, notes
         )
         VALUES ($1, $2, $3, 'STOCK_IN', $4, 0, 0, $4, 0, 0, 'PHARMACY_MANAGER', $5, 'Initial stock listing added')`,
        [inv.id, inv.pharmacyId, inv.medicineId, inv.quantity, data.actorId],
      );

      return inv;
    });
  },

  async updateWithLog(
    id: number,
    managerId: number,
    updates: {
      quantity?: number;
      unitPrice?: string;
      isAvailable?: boolean;
      notes?: string;
    },
  ) {
    return withTransaction(async (client) => {
      const invRes = await client.query(
        'SELECT * FROM pharmacy_inventory WHERE id = $1 LIMIT 1 FOR UPDATE',
        [id],
      );
      if (!invRes.rows[0]) return { status: 404 as const, error: 'Inventory listing not found' };
      const inv = mapPharmacyInventory(invRes.rows[0]);

      const pharmRes = await client.query(
        'SELECT manager_id FROM pharmacies WHERE id = $1 LIMIT 1',
        [inv.pharmacyId],
      );
      if (!pharmRes.rows[0] || pharmRes.rows[0].manager_id !== managerId) {
        return { status: 403 as const, error: 'Unauthorized pharmacy access' };
      }

      const nextQty = updates.quantity ?? inv.quantity;
      if (nextQty < inv.reservedQuantity) {
        return {
          status: 400 as const,
          error: `Physical stock (${nextQty}) cannot be reduced below active reserved quantity (${inv.reservedQuantity})`,
        };
      }

      const updatedRes = await client.query(
        `UPDATE pharmacy_inventory
         SET quantity = $1, unit_price = $2, is_available = $3, updated_at = NOW()
         WHERE id = $4
         RETURNING *`,
        [nextQty, updates.unitPrice ?? inv.unitPrice, updates.isAvailable ?? inv.isAvailable, id],
      );

      if (nextQty !== inv.quantity) {
        await client.query(
          `INSERT INTO inventory_logs (
             inventory_id, pharmacy_id, medicine_id, action_type,
             quantity_change, reserved_change, quantity_before, quantity_after,
             reserved_before, reserved_after, actor_role, actor_id, notes
           )
           VALUES ($1, $2, $3, 'STOCK_ADJUST', $4, 0, $5, $6, $7, $7, 'PHARMACY_MANAGER', $8, $9)`,
          [
            inv.id,
            inv.pharmacyId,
            inv.medicineId,
            nextQty - inv.quantity,
            inv.quantity,
            nextQty,
            inv.reservedQuantity,
            managerId,
            updates.notes || 'Manual stock adjustment',
          ],
        );
      }

      return { status: 200 as const, item: mapPharmacyInventory(updatedRes.rows[0]) };
    });
  },
};
