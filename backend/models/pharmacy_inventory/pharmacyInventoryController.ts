import type { Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { pharmacyInventoryService } from './pharmacyInventoryService.ts';

export const addInventorySchema = z.object({
  pharmacyId: z.number().int().positive(),
  medicineId: z.number().int().positive(),
  quantity: z.number().int().min(0),
  unitPrice: z.number().min(0),
  isAvailable: z.boolean().default(true),
});

export const updateInventorySchema = z.object({
  quantity: z.number().int().min(0).optional(),
  unitPrice: z.number().min(0).optional(),
  isAvailable: z.boolean().optional(),
  notes: z.string().max(250).optional(),
});

export const pharmacyInventoryController = {
  async getPublicByPharmacy(req: AuthRequest, res: Response): Promise<void> {
    const pharmacyId = parsePositiveIntId(req.params['pharmacyId'], 'pharmacy ID');
    const items = await pharmacyInventoryService.getPublicPharmacyInventory(pharmacyId, req.actor);
    res.json({ items });
  },

  async listManagerInventory(req: AuthRequest, res: Response): Promise<void> {
    const rawPharmacyId = req.query['pharmacyId'];
    const pharmacyIdParam =
      rawPharmacyId !== undefined && rawPharmacyId !== ''
        ? parsePositiveIntId(rawPharmacyId, 'pharmacy ID')
        : null;
    const result = await pharmacyInventoryService.getManagerInventory(
      req.actor!.id,
      pharmacyIdParam,
    );
    res.json(result);
  },

  async addItem(req: AuthRequest, res: Response): Promise<void> {
    const item = await pharmacyInventoryService.addInventoryItem(req.actor!.id, req.body);
    res.status(201).json({ item });
  },

  async updateItem(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'inventory ID');
    const item = await pharmacyInventoryService.updateInventoryItem(id, req.actor!.id, req.body);
    res.json({ item });
  },
};
