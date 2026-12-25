import { pool } from '../../db/index.ts';
import { mapMedicineCategory } from '../../db/schema.ts';

export const medicineCategoryRepository = {
  async list(includeInactive: boolean) {
    const res = includeInactive
      ? await pool.query('SELECT * FROM medicine_categories ORDER BY name ASC')
      : await pool.query(
          'SELECT * FROM medicine_categories WHERE is_active = true ORDER BY name ASC',
        );
    return res.rows.map(mapMedicineCategory);
  },

  async findById(id: number) {
    const res = await pool.query(
      'SELECT * FROM medicine_categories WHERE id = $1 LIMIT 1',
      [id],
    );
    return res.rows[0] ? mapMedicineCategory(res.rows[0]) : null;
  },

  async create(data: { name: string; description: string | null; isActive: boolean }) {
    const res = await pool.query(
      `INSERT INTO medicine_categories (name, description, is_active)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [data.name, data.description, data.isActive],
    );
    return mapMedicineCategory(res.rows[0]);
  },

  async update(
    id: number,
    data: { name: string; description: string | null; isActive: boolean },
  ) {
    const res = await pool.query(
      `UPDATE medicine_categories
       SET name = $1, description = $2, is_active = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [data.name, data.description, data.isActive, id],
    );
    return res.rows[0] ? mapMedicineCategory(res.rows[0]) : null;
  },
};
