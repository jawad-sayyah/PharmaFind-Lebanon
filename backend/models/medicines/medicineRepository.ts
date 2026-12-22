import { pool } from '../../db/index.ts';
import { mapMedicine } from '../../db/schema.ts';

export const medicineRepository = {
  async listWithCategory(filters: {
    includeInactive: boolean;
    q?: string;
    categoryId?: number | null;
    dosageForm?: string;
    strength?: string;
    docReq?: string;
  }) {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!filters.includeInactive) {
      conditions.push('m.is_active = true');
    }
    if (filters.q) {
      params.push(`%${filters.q}%`);
      const idx = params.length;
      conditions.push(
        `(m.brand_name ILIKE $${idx} OR m.generic_name ILIKE $${idx} OR m.strength ILIKE $${idx} OR m.manufacturer ILIKE $${idx})`,
      );
    }
    if (filters.categoryId && Number.isInteger(filters.categoryId)) {
      params.push(filters.categoryId);
      conditions.push(`m.category_id = $${params.length}`);
    }
    if (filters.dosageForm) {
      params.push(`%${filters.dosageForm}%`);
      conditions.push(`m.dosage_form ILIKE $${params.length}`);
    }
    if (filters.strength) {
      params.push(`%${filters.strength}%`);
      conditions.push(`m.strength ILIKE $${params.length}`);
    }
    if (filters.docReq && ['NONE', 'PRESCRIPTION', 'CONTROLLED_AUTH'].includes(filters.docReq)) {
      params.push(filters.docReq);
      conditions.push(`m.document_requirement = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await pool.query<{
      id: number;
      categoryId: number;
      categoryName: string;
      brandName: string;
      genericName: string;
      strength: string;
      dosageForm: string;
      manufacturer: string;
      description: string | null;
      documentRequirement: string;
      isActive: boolean;
      createdAt: Date;
    }>(
      `SELECT
         m.id,
         m.category_id AS "categoryId",
         mc.name AS "categoryName",
         m.brand_name AS "brandName",
         m.generic_name AS "genericName",
         m.strength,
         m.dosage_form AS "dosageForm",
         m.manufacturer,
         m.description,
         m.document_requirement AS "documentRequirement",
         m.is_active AS "isActive",
         m.created_at AS "createdAt"
       FROM medicines m
       INNER JOIN medicine_categories mc ON m.category_id = mc.id
       ${whereClause}
       ORDER BY m.brand_name ASC`,
      params,
    );
    return res.rows;
  },

  async listApprovedActiveInventorySummaries() {
    const res = await pool.query<{
      medicineId: number;
      pharmacyId: number;
      unitPrice: string;
      quantity: number;
      reservedQuantity: number;
      isAvailable: boolean;
    }>(
      `SELECT
         pi.medicine_id AS "medicineId",
         pi.pharmacy_id AS "pharmacyId",
         pi.unit_price AS "unitPrice",
         pi.quantity,
         pi.reserved_quantity AS "reservedQuantity",
         pi.is_available AS "isAvailable"
       FROM pharmacy_inventory pi
       INNER JOIN pharmacies p ON pi.pharmacy_id = p.id
       WHERE p.approval_status = 'APPROVED'
         AND p.is_active = true
         AND pi.is_available = true`,
    );
    return res.rows;
  },

  async findWithCategoryById(id: number) {
    const res = await pool.query<{
      id: number;
      categoryId: number;
      categoryName: string;
      brandName: string;
      genericName: string;
      strength: string;
      dosageForm: string;
      manufacturer: string;
      description: string | null;
      documentRequirement: string;
      isActive: boolean;
    }>(
      `SELECT
         m.id,
         m.category_id AS "categoryId",
         mc.name AS "categoryName",
         m.brand_name AS "brandName",
         m.generic_name AS "genericName",
         m.strength,
         m.dosage_form AS "dosageForm",
         m.manufacturer,
         m.description,
         m.document_requirement AS "documentRequirement",
         m.is_active AS "isActive"
       FROM medicines m
       INNER JOIN medicine_categories mc ON m.category_id = mc.id
       WHERE m.id = $1
       LIMIT 1`,
      [id],
    );
    return res.rows[0] ?? null;
  },

  async listApprovedOffersForMedicine(medicineId: number) {
    const res = await pool.query<{
      inventoryId: number;
      pharmacyId: number;
      pharmacyName: string;
      governorate: string;
      city: string;
      address: string;
      phone: string;
      latitude: number;
      longitude: number;
      quantity: number;
      reservedQuantity: number;
      unitPrice: string;
      isAvailable: boolean;
      updatedAt: Date;
    }>(
      `SELECT
         pi.id AS "inventoryId",
         p.id AS "pharmacyId",
         p.name AS "pharmacyName",
         p.governorate,
         p.city,
         p.address,
         p.phone,
         p.latitude,
         p.longitude,
         pi.quantity,
         pi.reserved_quantity AS "reservedQuantity",
         pi.unit_price AS "unitPrice",
         pi.is_available AS "isAvailable",
         pi.updated_at AS "updatedAt"
       FROM pharmacy_inventory pi
       INNER JOIN pharmacies p ON pi.pharmacy_id = p.id
       WHERE pi.medicine_id = $1
         AND p.approval_status = 'APPROVED'
         AND p.is_active = true
         AND pi.is_available = true
       ORDER BY pi.unit_price ASC`,
      [medicineId],
    );
    return res.rows;
  },

  async findById(id: number) {
    const res = await pool.query('SELECT * FROM medicines WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? mapMedicine(res.rows[0]) : null;
  },

  async create(data: {
    categoryId: number;
    brandName: string;
    genericName: string;
    strength: string;
    dosageForm: string;
    manufacturer: string;
    description: string | null;
    documentRequirement: 'NONE' | 'PRESCRIPTION' | 'CONTROLLED_AUTH';
    isActive: boolean;
  }) {
    const res = await pool.query(
      `INSERT INTO medicines (
         category_id, brand_name, generic_name, strength, dosage_form,
         manufacturer, description, document_requirement, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        data.categoryId,
        data.brandName,
        data.genericName,
        data.strength,
        data.dosageForm,
        data.manufacturer,
        data.description,
        data.documentRequirement,
        data.isActive,
      ],
    );
    return mapMedicine(res.rows[0]);
  },

  async update(
    id: number,
    data: {
      categoryId: number;
      brandName: string;
      genericName: string;
      strength: string;
      dosageForm: string;
      manufacturer: string;
      description: string | null;
      documentRequirement: string;
      isActive: boolean;
    },
  ) {
    const res = await pool.query(
      `UPDATE medicines
       SET
         category_id = $1,
         brand_name = $2,
         generic_name = $3,
         strength = $4,
         dosage_form = $5,
         manufacturer = $6,
         description = $7,
         document_requirement = $8,
         is_active = $9,
         updated_at = NOW()
       WHERE id = $10
       RETURNING *`,
      [
        data.categoryId,
        data.brandName,
        data.genericName,
        data.strength,
        data.dosageForm,
        data.manufacturer,
        data.description,
        data.documentRequirement,
        data.isActive,
        id,
      ],
    );
    return res.rows[0] ? mapMedicine(res.rows[0]) : null;
  },
};
