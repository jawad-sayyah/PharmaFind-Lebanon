import { pool } from '../../db/index.ts';
import { mapAdmin, mapPharmacy } from '../../db/schema.ts';

export const adminRepository = {
  async findByEmail(email: string) {
    const lower = email.trim().toLowerCase();
    const res = await pool.query(
      'SELECT * FROM admins WHERE LOWER(email) = $1 LIMIT 1',
      [lower],
    );
    return res.rows[0] ? mapAdmin(res.rows[0]) : null;
  },

  async findById(id: number) {
    const res = await pool.query('SELECT * FROM admins WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? mapAdmin(res.rows[0]) : null;
  },

  async create(data: { email: string; fullName: string; passwordHash: string }) {
    const res = await pool.query(
      `INSERT INTO admins (email, full_name, password_hash, is_active)
       VALUES ($1, $2, $3, true)
       RETURNING *`,
      [data.email, data.fullName, data.passwordHash],
    );
    return mapAdmin(res.rows[0]);
  },

  async listAll() {
    const res = await pool.query('SELECT * FROM admins');
    return res.rows.map(mapAdmin);
  },

  async listAllPharmaciesWithManager() {
    const res = await pool.query(
      `SELECT
         p.*,
         pm.full_name AS manager_name,
         pm.email AS manager_email,
         pm.phone AS manager_phone
       FROM pharmacies p
       INNER JOIN pharmacy_managers pm ON p.manager_id = pm.id
       ORDER BY p.created_at DESC`,
    );

    return res.rows.map((r) => ({
      ...mapPharmacy(r),
      managerName: r.manager_name as string,
      managerEmail: r.manager_email as string,
      managerPhone: r.manager_phone as string,
    }));
  },

  async getReportsData() {
    const [
      userCounts,
      managerCounts,
      pharmacyCounts,
      medicineCounts,
      reservationCounts,
      recentLogs,
      invAgg,
    ] = await Promise.all([
      pool.query<{ total: number }>('SELECT COUNT(*)::int AS total FROM users'),
      pool.query<{ total: number }>('SELECT COUNT(*)::int AS total FROM pharmacy_managers'),
      pool.query<{ approvalStatus: string; count: number }>(
        `SELECT approval_status AS "approvalStatus", COUNT(*)::int AS count
         FROM pharmacies
         GROUP BY approval_status`,
      ),
      pool.query<{ total: number }>('SELECT COUNT(*)::int AS total FROM medicines'),
      pool.query<{ status: string; count: number }>(
        `SELECT status, COUNT(*)::int AS count
         FROM reservations
         GROUP BY status`,
      ),
      pool.query<{
        id: number;
        actionType: string;
        quantityChange: number;
        reservedChange: number;
        actorRole: string;
        notes: string | null;
        createdAt: Date;
        pharmacyName: string;
        brandName: string;
      }>(
        `SELECT
           il.id,
           il.action_type AS "actionType",
           il.quantity_change AS "quantityChange",
           il.reserved_change AS "reservedChange",
           il.actor_role AS "actorRole",
           il.notes,
           il.created_at AS "createdAt",
           p.name AS "pharmacyName",
           m.brand_name AS "brandName"
         FROM inventory_logs il
         INNER JOIN pharmacies p ON il.pharmacy_id = p.id
         INNER JOIN medicines m ON il.medicine_id = m.id
         ORDER BY il.created_at DESC
         LIMIT 40`,
      ),
      pool.query<{
        totalListings: number;
        totalPhysicalUnits: number;
        totalReservedUnits: number;
      }>(
        `SELECT
           COUNT(*)::int AS "totalListings",
           COALESCE(SUM(quantity), 0)::int AS "totalPhysicalUnits",
           COALESCE(SUM(reserved_quantity), 0)::int AS "totalReservedUnits"
         FROM pharmacy_inventory`,
      ),
    ]);

    return {
      summary: {
        totalCustomers: userCounts.rows[0]?.total ?? 0,
        totalManagers: managerCounts.rows[0]?.total ?? 0,
        totalMedicines: medicineCounts.rows[0]?.total ?? 0,
        pharmaciesByStatus: pharmacyCounts.rows,
        reservationsByStatus: reservationCounts.rows,
        inventory: invAgg.rows[0] ?? {
          totalListings: 0,
          totalPhysicalUnits: 0,
          totalReservedUnits: 0,
        },
      },
      recentActivity: recentLogs.rows,
    };
  },
};
