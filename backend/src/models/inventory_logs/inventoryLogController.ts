import type { Response } from 'express';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { inventoryLogService } from './inventoryLogService.ts';

export const inventoryLogController = {
  async getItemLogs(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'inventory ID');
    const logs = await inventoryLogService.getInventoryItemLogs(id, req.actor!);
    res.json({ logs });
  },

  async getPharmacyLogs(req: AuthRequest, res: Response): Promise<void> {
    const pharmacyIdParam = req.query['pharmacyId'] ? Number(req.query['pharmacyId']) : null;
    const logs = await inventoryLogService.getPharmacyInventoryLogs(req.actor!.id, pharmacyIdParam);
    res.json({ logs });
  },
};
