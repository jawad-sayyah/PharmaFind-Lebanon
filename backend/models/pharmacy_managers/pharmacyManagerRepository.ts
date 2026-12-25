import { pool } from '../../db/index.ts';
import { mapPharmacy, mapPharmacyManager } from '../../db/schema.ts';

export const pharmacyManagerRepository = {
  async findByEmail(email: string) {
    const lower = email.trim().toLowerCase();
    const res = await pool.query(
      'SELECT * FROM pharmacy_managers WHERE LOWER(email) = $1 LIMIT 1',
      [lower],
    );
    return res.rows[0] ? mapPharmacyManager(res.rows[0]) : null;
  },

  async findById(id: number) {
    const res = await pool.query(
      'SELECT * FROM pharmacy_managers WHERE id = $1 LIMIT 1',
      [id],
    );
    return res.rows[0] ? mapPharmacyManager(res.rows[0]) : null;
  },

  async create(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone: string;
    licenseNumber: string;
  }) {
    const res = await pool.query(
      `INSERT INTO pharmacy_managers (
         email, password_hash, full_name, phone, license_number, is_active
       )
       VALUES ($1, $2, $3, $4, $5, true)
       RETURNING *`,
      [data.email, data.passwordHash, data.fullName, data.phone, data.licenseNumber],
    );
    return mapPharmacyManager(res.rows[0]);
  },

  async updateProfile(
    id: number,
    data: { fullName: string; phone: string; licenseNumber: string },
  ) {
    const res = await pool.query(
      `UPDATE pharmacy_managers
       SET full_name = $1, phone = $2, license_number = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [data.fullName, data.phone, data.licenseNumber, id],
    );
    return res.rows[0] ? mapPharmacyManager(res.rows[0]) : null;
  },

  async findOwnedPharmacies(managerId: number) {
    const res = await pool.query(
      'SELECT * FROM pharmacies WHERE manager_id = $1',
      [managerId],
    );
    return res.rows.map(mapPharmacy);
  },

  async listAccounts() {
    const res = await pool.query<{
      id: number;
      email: string;
      fullName: string;
      phone: string;
      licenseNumber: string;
      isActive: boolean;
      createdAt: Date;
    }>(
      `SELECT
         id,
         email,
         full_name AS "fullName",
         phone,
         license_number AS "licenseNumber",
         is_active AS "isActive",
         created_at AS "createdAt"
       FROM pharmacy_managers
       ORDER BY created_at DESC`,
    );
    return res.rows;
  },

  async setActiveStatus(id: number, isActive: boolean) {
    const res = await pool.query<{ id: number; isActive: boolean }>(
      `UPDATE pharmacy_managers
       SET is_active = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, is_active AS "isActive"`,
      [isActive, id],
    );
    return res.rows[0] ?? null;
  },
};
