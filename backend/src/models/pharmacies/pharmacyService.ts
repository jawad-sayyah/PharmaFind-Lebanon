import { computeHaversineKm } from '../../domain/rules.ts';
import type { AuthenticatedActor } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { createNotification } from '../notifications/notificationService.ts';
import {
  pharmacyHourRepository,
  type PharmacyHourInput,
} from '../pharmacy_hours/pharmacyHourRepository.ts';
import { pharmacyRepository } from './pharmacyRepository.ts';

const DEFAULT_HOURS: PharmacyHourInput[] = Array.from({ length: 7 }, (_, day) => ({
  dayOfWeek: day,
  openTime: day === 0 ? '09:00' : '08:30',
  closeTime: day === 0 ? '14:00' : '21:00',
  isClosed: false,
}));

export const pharmacyService = {
  async listPharmacies(
    filters: {
      search?: string;
      city?: string;
      governorate?: string;
      medicineId?: number | null;
      lat?: number | null;
      lng?: number | null;
      radiusKm?: number | null;
      mine?: boolean;
      includeAll?: boolean;
    },
    actor?: AuthenticatedActor,
  ) {
    const rows = await pharmacyRepository.listPharmacies({
      managerId: filters.mine && actor?.role === 'PHARMACY_MANAGER' ? actor.id : undefined,
      includeAll: actor?.role === 'ADMIN' && Boolean(filters.includeAll),
      search: filters.search,
      city: filters.city,
      governorate: filters.governorate,
    });

    let filtered = rows;
    const inventoryByPharmacy = new Map<number, { unitPrice: string; availableQuantity: number }>();

    if (filters.medicineId && Number.isInteger(filters.medicineId)) {
      const invRows = await pharmacyRepository.listInStockByMedicine(filters.medicineId);
      for (const inv of invRows) {
        inventoryByPharmacy.set(inv.pharmacyId, {
          unitPrice: inv.unitPrice,
          availableQuantity: inv.quantity - inv.reservedQuantity,
        });
      }
      filtered = filtered.filter((p) => inventoryByPharmacy.has(p.id));
    }

    const allHours = await pharmacyHourRepository.listAll();
    const hoursMap = new Map<number, typeof allHours>();
    for (const h of allHours) {
      const arr = hoursMap.get(h.pharmacyId) ?? [];
      arr.push(h);
      hoursMap.set(h.pharmacyId, arr);
    }

    const hasCoords =
      filters.lat !== null &&
      filters.lat !== undefined &&
      filters.lng !== null &&
      filters.lng !== undefined &&
      Number.isFinite(filters.lat) &&
      Number.isFinite(filters.lng);

    let enriched = filtered.map((p) => {
      const distanceKm = hasCoords
        ? computeHaversineKm(filters.lat!, filters.lng!, p.latitude, p.longitude)
        : null;
      const medStock = inventoryByPharmacy.get(p.id) ?? null;
      return {
        ...p,
        distanceKm,
        medicineStock: medStock,
        hours: hoursMap.get(p.id) ?? [],
      };
    });

    if (
      filters.radiusKm !== null &&
      filters.radiusKm !== undefined &&
      Number.isFinite(filters.radiusKm) &&
      hasCoords
    ) {
      enriched = enriched.filter((p) => p.distanceKm !== null && p.distanceKm <= filters.radiusKm!);
    }
    if (hasCoords) {
      enriched.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }

    return enriched;
  },

  async getPharmacyById(id: number, actor?: AuthenticatedActor) {
    const pharmacy = await pharmacyRepository.findById(id);
    if (!pharmacy) {
      throw new AppError(404, 'Pharmacy not found');
    }

    const isOwner = actor?.role === 'PHARMACY_MANAGER' && pharmacy.managerId === actor.id;
    const isAdmin = actor?.role === 'ADMIN';
    if (!isOwner && !isAdmin && (pharmacy.approvalStatus !== 'APPROVED' || !pharmacy.isActive)) {
      throw new AppError(404, 'Pharmacy not found');
    }

    const hours = await pharmacyHourRepository.listByPharmacyId(id);
    return { ...pharmacy, hours };
  },

  async createPharmacy(
    managerId: number,
    input: {
      name: string;
      licenseNumber: string;
      phone: string;
      email?: string;
      governorate: string;
      city: string;
      address: string;
      latitude: number;
      longitude: number;
    },
  ) {
    const duplicate = await pharmacyRepository.findByLicense(input.licenseNumber.trim());
    if (duplicate) {
      throw new AppError(409, 'A pharmacy with this license number is already registered');
    }

    return pharmacyRepository.createWithDefaultHours(
      {
        managerId,
        name: input.name.trim(),
        licenseNumber: input.licenseNumber.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || null,
        governorate: input.governorate.trim(),
        city: input.city.trim(),
        address: input.address.trim(),
        latitude: input.latitude,
        longitude: input.longitude,
      },
      DEFAULT_HOURS,
    );
  },

  async updatePharmacy(
    id: number,
    managerId: number,
    input: {
      name?: string;
      phone?: string;
      email?: string;
      governorate?: string;
      city?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
    },
  ) {
    const existing = await pharmacyRepository.findById(id);
    if (!existing) throw new AppError(404, 'Pharmacy not found');
    if (existing.managerId !== managerId) {
      throw new AppError(403, 'You do not have permission to manage this pharmacy');
    }

    return pharmacyRepository.updateProfile(id, {
      name: input.name?.trim() ?? existing.name,
      phone: input.phone?.trim() ?? existing.phone,
      email: input.email !== undefined ? input.email?.trim() || null : existing.email,
      governorate: input.governorate?.trim() ?? existing.governorate,
      city: input.city?.trim() ?? existing.city,
      address: input.address?.trim() ?? existing.address,
      latitude: input.latitude ?? existing.latitude,
      longitude: input.longitude ?? existing.longitude,
    });
  },

  async approvePharmacy(id: number, adminId: number) {
    const existing = await pharmacyRepository.findById(id);
    if (!existing) throw new AppError(404, 'Pharmacy not found');

    const updated = await pharmacyRepository.updateModerationStatus(id, {
      approvalStatus: 'APPROVED',
      isActive: true,
      rejectionReason: null,
      reviewedBy: adminId,
    });

    await createNotification({
      recipientRole: 'PHARMACY_MANAGER',
      recipientId: existing.managerId,
      type: 'PHARMACY_APPROVED',
      title: 'Pharmacy Approved',
      message: `${existing.name} has been approved and is now visible on PharmaFind Lebanon.`,
      referenceType: 'PHARMACY',
      referenceId: id,
    });

    return updated;
  },

  async rejectPharmacy(id: number, adminId: number, rawReason?: string) {
    const existing = await pharmacyRepository.findById(id);
    if (!existing) throw new AppError(404, 'Pharmacy not found');

    const reason =
      typeof rawReason === 'string' && rawReason.trim().length >= 3
        ? rawReason.trim()
        : 'Registration requirements not satisfied';

    const updated = await pharmacyRepository.updateModerationStatus(id, {
      approvalStatus: 'REJECTED',
      rejectionReason: reason,
      reviewedBy: adminId,
    });

    await createNotification({
      recipientRole: 'PHARMACY_MANAGER',
      recipientId: existing.managerId,
      type: 'PHARMACY_REJECTED',
      title: 'Pharmacy Registration Rejected',
      message: `${existing.name} was not approved: ${reason}`,
      referenceType: 'PHARMACY',
      referenceId: id,
    });

    return updated;
  },

  async suspendPharmacy(id: number, adminId: number, rawReason?: string) {
    const existing = await pharmacyRepository.findById(id);
    if (!existing) throw new AppError(404, 'Pharmacy not found');

    const reason =
      typeof rawReason === 'string' && rawReason.trim()
        ? rawReason.trim()
        : 'Suspended by platform administrator';

    const updated = await pharmacyRepository.updateModerationStatus(id, {
      approvalStatus: 'SUSPENDED',
      isActive: false,
      rejectionReason: reason,
      reviewedBy: adminId,
    });

    await createNotification({
      recipientRole: 'PHARMACY_MANAGER',
      recipientId: existing.managerId,
      type: 'PHARMACY_SUSPENDED',
      title: 'Pharmacy Suspended',
      message: `${existing.name} has been suspended: ${reason}`,
      referenceType: 'PHARMACY',
      referenceId: id,
    });

    return updated;
  },
};
