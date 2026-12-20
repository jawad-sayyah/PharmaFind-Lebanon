import type { AuthenticatedActor } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { medicineCategoryRepository } from './medicineCategoryRepository.ts';

export const medicineCategoryService = {
  async listCategories(includeAll: boolean, actor?: AuthenticatedActor) {
    const includeInactive = actor?.role === 'ADMIN' && includeAll;
    return medicineCategoryRepository.list(includeInactive);
  },

  async createCategory(input: { name: string; description?: string; isActive?: boolean }) {
    return medicineCategoryRepository.create({
      name: input.name.trim(),
      description: input.description?.trim() || null,
      isActive: input.isActive ?? true,
    });
  },

  async updateCategory(
    id: number,
    input: { name?: string; description?: string; isActive?: boolean },
  ) {
    const existing = await medicineCategoryRepository.findById(id);
    if (!existing) throw new AppError(404, 'Category not found');

    return medicineCategoryRepository.update(id, {
      name: input.name?.trim() ?? existing.name,
      description:
        input.description !== undefined ? input.description?.trim() || null : existing.description,
      isActive: input.isActive ?? existing.isActive,
    });
  },
};
