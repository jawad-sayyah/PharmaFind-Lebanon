import type { AuthenticatedActor } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { pharmacyInventoryRepository } from '../pharmacy_inventory/pharmacyInventoryRepository.ts';
import { inventoryLogRepository } from './inventoryLogRepository.ts';

export const inventoryLogService = {
  async getInventoryItemLogs(id: number, actor: AuthenticatedActor) {
    const inv = await pharmacyInventoryRepository.findById(id);
    if (!inv) throw new AppError(404, 'Inventory item not found');

    if (actor.role === 'PHARMACY_MANAGER') {
      const pharm = await pharmacyInventoryRepository.findPharmacyById(inv.pharmacyId);
      if (!pharm || pharm.managerId !== actor.id) {
        throw new AppError(403, 'Unauthorized pharmacy access');
      }
    }

    return inventoryLogRepository.listByInventoryId(id);
  },

  async getPharmacyInventoryLogs(managerId: number, pharmacyIdParam: number | null) {
    const managerPharms = await pharmacyInventoryRepository.listManagerPharmacies(managerId);
    if (managerPharms.length === 0) return [];

    const pharmId = pharmacyIdParam ?? managerPharms[0].id;
    if (!managerPharms.some((p) => p.id === pharmId)) {
      throw new AppError(403, 'Unauthorized pharmacy access');
    }

    return inventoryLogRepository.listByPharmacyId(pharmId);
  },
};
