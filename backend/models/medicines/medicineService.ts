import type { AuthenticatedActor } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { medicineRepository } from './medicineRepository.ts';

export const medicineService = {
  async searchMedicines(
    filters: {
      q?: string;
      categoryId?: number | null;
      dosageForm?: string;
      strength?: string;
      documentRequirement?: string;
      inStockOnly?: boolean;
      minPrice?: number | null;
      maxPrice?: number | null;
      sortBy?: string;
      page?: number;
      pageSize?: number;
      includeAll?: boolean;
    },
    actor?: AuthenticatedActor,
  ) {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, filters.pageSize ?? 24));
    const includeInactive = actor?.role === 'ADMIN' && Boolean(filters.includeAll);

    const [medRows, invRows] = await Promise.all([
      medicineRepository.listWithCategory({
        includeInactive,
        q: filters.q,
        categoryId: filters.categoryId,
        dosageForm: filters.dosageForm,
        strength: filters.strength,
        docReq: filters.documentRequirement,
      }),
      medicineRepository.listApprovedActiveInventorySummaries(),
    ]);

    const aggMap = new Map<
      number,
      {
        pharmacyCount: number;
        inStockCount: number;
        totalAvailableUnits: number;
        minPrice: number | null;
        maxPrice: number | null;
      }
    >();

    for (const inv of invRows) {
      const avail = Math.max(0, inv.quantity - inv.reservedQuantity);
      const price = Number(inv.unitPrice);
      const curr = aggMap.get(inv.medicineId) ?? {
        pharmacyCount: 0,
        inStockCount: 0,
        totalAvailableUnits: 0,
        minPrice: null,
        maxPrice: null,
      };
      curr.pharmacyCount += 1;
      if (avail > 0) {
        curr.inStockCount += 1;
        curr.totalAvailableUnits += avail;
      }
      curr.minPrice = curr.minPrice === null ? price : Math.min(curr.minPrice, price);
      curr.maxPrice = curr.maxPrice === null ? price : Math.max(curr.maxPrice, price);
      aggMap.set(inv.medicineId, curr);
    }

    let combined = medRows.map((m) => {
      const agg = aggMap.get(m.id) ?? {
        pharmacyCount: 0,
        inStockCount: 0,
        totalAvailableUnits: 0,
        minPrice: null,
        maxPrice: null,
      };
      return { ...m, ...agg };
    });

    if (filters.inStockOnly) {
      combined = combined.filter((m) => m.totalAvailableUnits > 0);
    }
    if (filters.minPrice !== null && filters.minPrice !== undefined && Number.isFinite(filters.minPrice)) {
      combined = combined.filter((m) => m.minPrice !== null && m.minPrice >= filters.minPrice!);
    }
    if (filters.maxPrice !== null && filters.maxPrice !== undefined && Number.isFinite(filters.maxPrice)) {
      combined = combined.filter((m) => m.minPrice !== null && m.minPrice <= filters.maxPrice!);
    }

    if (filters.sortBy === 'price_asc') {
      combined.sort((a, b) => (a.minPrice ?? 999999) - (b.minPrice ?? 999999));
    } else if (filters.sortBy === 'price_desc') {
      combined.sort((a, b) => (b.minPrice ?? -1) - (a.minPrice ?? -1));
    } else if (filters.sortBy === 'availability') {
      combined.sort((a, b) => b.totalAvailableUnits - a.totalAvailableUnits);
    }

    const total = combined.length;
    const start = (page - 1) * pageSize;
    const paginated = combined.slice(start, start + pageSize);

    return {
      medicines: paginated,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
  },

  async getMedicineDetail(id: number, actor?: AuthenticatedActor) {
    const medicine = await medicineRepository.findWithCategoryById(id);
    if (!medicine || (!medicine.isActive && actor?.role !== 'ADMIN')) {
      throw new AppError(404, 'Medicine not found');
    }

    const listings = await medicineRepository.listApprovedOffersForMedicine(id);
    const offers = listings.map((row) => ({
      ...row,
      availableQuantity: Math.max(0, row.quantity - row.reservedQuantity),
      unitPriceNumber: Number(row.unitPrice),
    }));

    return { medicine, offers };
  },

  async createMedicine(input: {
    categoryId: number;
    brandName: string;
    genericName: string;
    strength: string;
    dosageForm: string;
    manufacturer: string;
    description?: string;
    documentRequirement: 'NONE' | 'PRESCRIPTION' | 'CONTROLLED_AUTH';
    isActive?: boolean;
  }) {
    return medicineRepository.create({
      categoryId: input.categoryId,
      brandName: input.brandName.trim(),
      genericName: input.genericName.trim(),
      strength: input.strength.trim(),
      dosageForm: input.dosageForm.trim(),
      manufacturer: input.manufacturer.trim(),
      description: input.description?.trim() || null,
      documentRequirement: input.documentRequirement,
      isActive: input.isActive ?? true,
    });
  },

  async updateMedicine(
    id: number,
    input: {
      categoryId?: number;
      brandName?: string;
      genericName?: string;
      strength?: string;
      dosageForm?: string;
      manufacturer?: string;
      description?: string;
      documentRequirement?: 'NONE' | 'PRESCRIPTION' | 'CONTROLLED_AUTH';
      isActive?: boolean;
    },
  ) {
    const existing = await medicineRepository.findById(id);
    if (!existing) throw new AppError(404, 'Medicine not found');

    return medicineRepository.update(id, {
      categoryId: input.categoryId ?? existing.categoryId,
      brandName: input.brandName?.trim() ?? existing.brandName,
      genericName: input.genericName?.trim() ?? existing.genericName,
      strength: input.strength?.trim() ?? existing.strength,
      dosageForm: input.dosageForm?.trim() ?? existing.dosageForm,
      manufacturer: input.manufacturer?.trim() ?? existing.manufacturer,
      description:
        input.description !== undefined ? input.description?.trim() || null : existing.description,
      documentRequirement: input.documentRequirement ?? existing.documentRequirement,
      isActive: input.isActive ?? existing.isActive,
    });
  },
};
