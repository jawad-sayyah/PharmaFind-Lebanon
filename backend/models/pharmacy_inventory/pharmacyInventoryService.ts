import { calculateAvailableQuantity } from '../../domain/rules.ts';
import type { AuthenticatedActor } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { pharmacyInventoryRepository } from './pharmacyInventoryRepository.ts';

export const pharmacyInventoryService = {
  async getPublicPharmacyInventory(pharmacyId: number, actor?: AuthenticatedActor) {
    const pharmacy = await pharmacyInventoryRepository.findPharmacyById(pharmacyId);
    if (!pharmacy) throw new AppError(404, 'Pharmacy not found');

    const isOwner = actor?.role === 'PHARMACY_MANAGER' && pharmacy.managerId === actor.id;
    const isAdmin = actor?.role === 'ADMIN';
    if (!isOwner && !isAdmin && (pharmacy.approvalStatus !== 'APPROVED' || !pharmacy.isActive)) {
      throw new AppError(404, 'Pharmacy not found');
    }

    const rows = await pharmacyInventoryRepository.listByPharmacy(pharmacyId, !isOwner && !isAdmin);
    return rows.map((row) => ({
      ...row,
      availableQuantity: calculateAvailableQuantity(row.quantity, row.reservedQuantity),
    }));
  },

  async getManagerInventory(managerId: number, pharmacyIdParam: number | null) {
    const managerPharmacies = await pharmacyInventoryRepository.listManagerPharmacies(managerId);
    if (managerPharmacies.length === 0) {
      return { items: [], pharmacies: [] };
    }

    const targetPharmacy = pharmacyIdParam
      ? managerPharmacies.find((p) => p.id === pharmacyIdParam)
      : managerPharmacies[0];

    if (!targetPharmacy) {
      throw new AppError(403, 'You do not have access to the requested pharmacy');
    }

    const rows = await pharmacyInventoryRepository.listByPharmacy(targetPharmacy.id, false);
    const items = rows.map((row) => ({
      ...row,
      availableQuantity: calculateAvailableQuantity(row.quantity, row.reservedQuantity),
    }));

    return { items, pharmacy: targetPharmacy, pharmacies: managerPharmacies };
  },

  async addInventoryItem(
    managerId: number,
    input: {
      pharmacyId: number;
      medicineId: number;
      quantity: number;
      unitPrice: number;
      isAvailable: boolean;
    },
  ) {
    const pharmacy = await pharmacyInventoryRepository.findPharmacyById(input.pharmacyId);
    if (!pharmacy || pharmacy.managerId !== managerId) {
      throw new AppError(403, 'Unauthorized pharmacy access');
    }

    const med = await pharmacyInventoryRepository.findMedicineById(input.medicineId);
    if (!med || !med.isActive) {
      throw new AppError(404, 'Medicine not found or inactive in catalog');
    }

    const existing = await pharmacyInventoryRepository.findExistingListing(
      input.pharmacyId,
      input.medicineId,
    );
    if (existing) {
      throw new AppError(409, 'This medicine is already in your pharmacy inventory');
    }

    const created = await pharmacyInventoryRepository.createWithLog({
      pharmacyId: input.pharmacyId,
      medicineId: input.medicineId,
      quantity: input.quantity,
      unitPrice: input.unitPrice.toFixed(2),
      isAvailable: input.isAvailable,
      actorId: managerId,
    });

    return {
      ...created,
      availableQuantity: calculateAvailableQuantity(created.quantity, created.reservedQuantity),
    };
  },

  async updateInventoryItem(
    id: number,
    managerId: number,
    input: {
      quantity?: number;
      unitPrice?: number;
      isAvailable?: boolean;
      notes?: string;
    },
  ) {
    const result = await pharmacyInventoryRepository.updateWithLog(id, managerId, {
      quantity: input.quantity,
      unitPrice: input.unitPrice !== undefined ? input.unitPrice.toFixed(2) : undefined,
      isAvailable: input.isAvailable,
      notes: input.notes?.trim(),
    });

    if (result.status !== 200) {
      throw new AppError(result.status, result.error);
    }

    return {
      ...result.item,
      availableQuantity: calculateAvailableQuantity(
        result.item.quantity,
        result.item.reservedQuantity,
      ),
    };
  },
};
