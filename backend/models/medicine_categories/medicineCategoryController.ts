import type { Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { medicineCategoryService } from './medicineCategoryService.ts';

export const categorySchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(300).optional(),
  isActive: z.boolean().optional(),
});

export const categoryUpdateSchema = categorySchema.partial();

export const medicineCategoryController = {
  async list(req: AuthRequest, res: Response): Promise<void> {
    const categories = await medicineCategoryService.listCategories(
      req.query['includeAll'] === 'true',
      req.actor,
    );
    res.json({ categories });
  },

  async create(req: AuthRequest, res: Response): Promise<void> {
    const category = await medicineCategoryService.createCategory(req.body);
    res.status(201).json({ category });
  },

  async update(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'category ID');
    const category = await medicineCategoryService.updateCategory(id, req.body);
    res.json({ category });
  },
};
