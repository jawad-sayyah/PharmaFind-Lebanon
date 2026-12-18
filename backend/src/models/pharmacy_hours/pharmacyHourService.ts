import type { AuthenticatedActor } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { pharmacyRepository } from '../pharmacies/pharmacyRepository.ts';
import { pharmacyHourRepository, type PharmacyHourInput } from './pharmacyHourRepository.ts';

export const pharmacyHourService = {
  async getHours(pharmacyId: number, actor?: AuthenticatedActor) {
    const existing = await pharmacyRepository.findById(pharmacyId);
    if (!existing) throw new AppError(404, 'Pharmacy not found');

    const isOwner = actor?.role === 'PHARMACY_MANAGER' && existing.managerId === actor.id;
    const isAdmin = actor?.role === 'ADMIN';
    if (!isOwner && !isAdmin && (existing.approvalStatus !== 'APPROVED' || !existing.isActive)) {
      throw new AppError(404, 'Pharmacy not found');
    }

    return pharmacyHourRepository.listByPharmacyId(pharmacyId);
  },

  async updateHours(pharmacyId: number, managerId: number, hours: PharmacyHourInput[]) {
    const existing = await pharmacyRepository.findById(pharmacyId);
    if (!existing) throw new AppError(404, 'Pharmacy not found');
    if (existing.managerId !== managerId) {
      throw new AppError(403, 'Unauthorized pharmacy access');
    }

    const uniqueDays = new Set(hours.map((h) => h.dayOfWeek));
    if (uniqueDays.size !== hours.length) {
      throw new AppError(400, 'Duplicate day_of_week entries are not allowed');
    }

    return pharmacyHourRepository.upsertHours(pharmacyId, hours);
  },
};
