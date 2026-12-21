import type { Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { medicineService } from './medicineService.ts';

export const medicineSchema = z.object({
  categoryId: z.number().int().positive(),
  brandName: z.string().min(2).max(150),
  genericName: z.string().min(2).max(150),
  strength: z.string().min(1).max(60),
  dosageForm: z.string().min(2).max(60),
  manufacturer: z.string().min(2).max(120),
  description: z.string().max(1000).optional(),
  documentRequirement: z.enum(['NONE', 'PRESCRIPTION', 'CONTROLLED_AUTH']).default('NONE'),
  isActive: z.boolean().optional(),
});

export const medicineUpdateSchema = medicineSchema.partial();

export const medicineController = {
  async list(req: AuthRequest, res: Response): Promise<void> {
    const result = await medicineService.searchMedicines(
      {
        q: typeof req.query['q'] === 'string' ? req.query['q'].trim() : '',
        categoryId: req.query['categoryId'] ? Number(req.query['categoryId']) : null,
        dosageForm:
          typeof req.query['dosageForm'] === 'string' ? req.query['dosageForm'].trim() : '',
        strength: typeof req.query['strength'] === 'string' ? req.query['strength'].trim() : '',
        documentRequirement:
          typeof req.query['documentRequirement'] === 'string'
            ? req.query['documentRequirement'].trim()
            : '',
        inStockOnly: req.query['inStock'] === 'true',
        maxPrice: req.query['maxPrice'] ? Number(req.query['maxPrice']) : null,
        minPrice: req.query['minPrice'] ? Number(req.query['minPrice']) : null,
        sortBy: typeof req.query['sort'] === 'string' ? req.query['sort'] : 'name',
        page: Number(req.query['page'] || 1),
        pageSize: Number(req.query['pageSize'] || 24),
        includeAll: req.query['includeAll'] === 'true',
      },
      req.actor,
    );
    res.json(result);
  },

  async getById(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'medicine ID');
    const result = await medicineService.getMedicineDetail(id, req.actor);
    res.json(result);
  },

  async create(req: AuthRequest, res: Response): Promise<void> {
    const medicine = await medicineService.createMedicine(req.body);
    res.status(201).json({ medicine });
  },

  async update(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'medicine ID');
    const medicine = await medicineService.updateMedicine(id, req.body);
    res.json({ medicine });
  },
};
