import { pool } from '../../db/index.ts';
import { mapUser } from '../../db/schema.ts';

export const userRepository = {
  async findByEmail(email: string) {
    const lower = email.trim().toLowerCase();
    const res = await pool.query(
      'SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1',
      [lower],
    );
    return res.rows[0] ? mapUser(res.rows[0]) : null;
  },

  async findById(id: number) {
    const res = await pool.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? mapUser(res.rows[0]) : null;
  },

  async create(data: {
    email: string;
    passwordHash?: string | null;
    fullName: string;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
  }) {
    const res = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, phone, address, city, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       RETURNING *`,
      [
        data.email,
        data.passwordHash ?? null,
        data.fullName,
        data.phone ?? null,
        data.address ?? null,
        data.city ?? null,
      ],
    );
    return mapUser(res.rows[0]);
  },

  async updateProfile(
    id: number,
    data: { fullName: string; phone: string | null; address: string | null; city: string | null },
  ) {
    const res = await pool.query(
      `UPDATE users
       SET full_name = $1, phone = $2, address = $3, city = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [data.fullName, data.phone, data.address, data.city, id],
    );
    return res.rows[0] ? mapUser(res.rows[0]) : null;
  },

  async listAccounts() {
    const res = await pool.query<{
      id: number;
      email: string;
      fullName: string;
      phone: string | null;
      city: string | null;
      isActive: boolean;
      createdAt: Date;
    }>(
      `SELECT
         id,
         email,
         full_name AS "fullName",
         phone,
         city,
         is_active AS "isActive",
         created_at AS "createdAt"
       FROM users
       ORDER BY created_at DESC`,
    );
    return res.rows;
  },

  async setActiveStatus(id: number, isActive: boolean) {
    const res = await pool.query<{ id: number; isActive: boolean }>(
      `UPDATE users
       SET is_active = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, is_active AS "isActive"`,
      [isActive, id],
    );
    return res.rows[0] ?? null;
  },
};
