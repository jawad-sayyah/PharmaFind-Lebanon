import { pool, withTransaction } from '../../db/index.ts';
import { mapPharmacy, mapPharmacyInventory } from '../../db/schema.ts';
import type { PharmacyHourInput } from '../pharmacy_hours/pharmacyHourRepository.ts';

export const pharmacyRepository = {
  async listPharmacies(filters: {
    managerId?: number;
    includeAll?: boolean;
    search?: string;
    city?: string;
    governorate?: string;
  }) {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.managerId !== undefined) {
      params.push(filters.managerId);
      conditions.push(`manager_id = $${params.length}`);
    } else if (!filters.includeAll) {
      conditions.push(`approval_status = 'APPROVED'`);
      conditions.push('is_active = true');
    }

    if (filters.search) {
      params.push(`%${filters.search}%`);
      const idx = params.length;
      conditions.push(`(name ILIKE $${idx} OR city ILIKE $${idx} OR address ILIKE $${idx})`);
    }
    if (filters.city) {
      params.push(`%${filters.city}%`);
      conditions.push(`city ILIKE $${params.length}`);
    }
    if (filters.governorate) {
      params.push(`%${filters.governorate}%`);
      conditions.push(`governorate ILIKE $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await pool.query(
      `SELECT * FROM pharmacies ${whereClause} ORDER BY name ASC`,
      params,
    );
    return res.rows.map(mapPharmacy);
  },

  async listInStockByMedicine(medicineId: number) {
    const res = await pool.query(
      `SELECT *
       FROM pharmacy_inventory
       WHERE medicine_id = $1
         AND is_available = true
         AND (quantity - reserved_quantity) > 0`,
      [medicineId],
    );
    return res.rows.map(mapPharmacyInventory);
  },

  async findById(id: number) {
    const res = await pool.query('SELECT * FROM pharmacies WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? mapPharmacy(res.rows[0]) : null;
  },

  async findByLicense(licenseNumber: string) {
    const res = await pool.query<{ id: number }>(
      'SELECT id FROM pharmacies WHERE license_number = $1 LIMIT 1',
      [licenseNumber],
    );
    return res.rows[0] ?? null;
  },

  async createWithDefaultHours(
    data: {
      managerId: number;
      name: string;
      licenseNumber: string;
      phone: string;
      email: string | null;
      governorate: string;
      city: string;
      address: string;
      latitude: number;
      longitude: number;
    },
    defaultHours: PharmacyHourInput[],
  ) {
    return withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO pharmacies (
           manager_id, name, license_number, phone, email, governorate, city,
           address, latitude, longitude, approval_status, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING', true)
         RETURNING *`,
        [
          data.managerId,
          data.name,
          data.licenseNumber,
          data.phone,
          data.email,
          data.governorate,
          data.city,
          data.address,
          data.latitude,
          data.longitude,
        ],
      );
      const pharmacy = mapPharmacy(inserted.rows[0]);

      for (const h of defaultHours) {
        await client.query(
          `INSERT INTO pharmacy_hours (pharmacy_id, day_of_week, open_time, close_time, is_closed)
           VALUES ($1, $2, $3, $4, $5)`,
          [pharmacy.id, h.dayOfWeek, h.openTime, h.closeTime, h.isClosed],
        );
      }

      return pharmacy;
    });
  },

  async updateProfile(
    id: number,
    data: {
      name: string;
      phone: string;
      email: string | null;
      governorate: string;
      city: string;
      address: string;
      latitude: number;
      longitude: number;
    },
  ) {
    const res = await pool.query(
      `UPDATE pharmacies
       SET
         name = $1,
         phone = $2,
         email = $3,
         governorate = $4,
         city = $5,
         address = $6,
         latitude = $7,
         longitude = $8,
         updated_at = NOW()
       WHERE id = $9
       RETURNING *`,
      [
        data.name,
        data.phone,
        data.email,
        data.governorate,
        data.city,
        data.address,
        data.latitude,
        data.longitude,
        id,
      ],
    );
    return res.rows[0] ? mapPharmacy(res.rows[0]) : null;
  },

  async updateModerationStatus(
    id: number,
    data: {
      approvalStatus: 'APPROVED' | 'REJECTED' | 'SUSPENDED';
      isActive?: boolean;
      rejectionReason: string | null;
      reviewedBy: number;
    },
  ) {
    const params: unknown[] = [
      data.approvalStatus,
      data.rejectionReason,
      data.reviewedBy,
    ];
    let isActiveSet = '';
    if (data.isActive !== undefined) {
      params.push(data.isActive);
      isActiveSet = `, is_active = $${params.length}`;
    }
    params.push(id);
    const idIdx = params.length;

    const res = await pool.query(
      `UPDATE pharmacies
       SET
         approval_status = $1,
         rejection_reason = $2,
         reviewed_by = $3,
         reviewed_at = NOW(),
         updated_at = NOW()
         ${isActiveSet}
       WHERE id = $${idIdx}
       RETURNING *`,
      params,
    );
    return res.rows[0] ? mapPharmacy(res.rows[0]) : null;
  },
};
