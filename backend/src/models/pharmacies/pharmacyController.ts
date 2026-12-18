import type { Response } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.ts';
import { parsePositiveIntId } from '../../middleware/validate.ts';
import { pharmacyService } from './pharmacyService.ts';

export const createPharmacySchema = z.object({
  name: z.string().min(2).max(150),
  licenseNumber: z.string().min(3).max(60),
  phone: z.string().min(6).max(30),
  email: z.string().email().optional().or(z.literal('')),
  governorate: z.string().min(2).max(80),
  city: z.string().min(2).max(80),
  address: z.string().min(4).max(250),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const updatePharmacySchema = createPharmacySchema.omit({ licenseNumber: true }).partial();

export const pharmacyController = {
  async list(req: AuthRequest, res: Response): Promise<void> {
    const pharmacies = await pharmacyService.listPharmacies(
      {
        search: typeof req.query['q'] === 'string' ? req.query['q'].trim() : '',
        city: typeof req.query['city'] === 'string' ? req.query['city'].trim() : '',
        governorate:
          typeof req.query['governorate'] === 'string' ? req.query['governorate'].trim() : '',
        medicineId: req.query['medicineId'] ? Number(req.query['medicineId']) : null,
        lat: req.query['lat'] !== undefined ? Number(req.query['lat']) : null,
        lng: req.query['lng'] !== undefined ? Number(req.query['lng']) : null,
        radiusKm: req.query['radiusKm'] !== undefined ? Number(req.query['radiusKm']) : null,
        mine: req.query['mine'] === 'true',
        includeAll: req.query['includeAll'] === 'true',
      },
      req.actor,
    );
    res.json({ pharmacies });
  },

  async getById(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'pharmacy ID');
    const pharmacy = await pharmacyService.getPharmacyById(id, req.actor);
    res.json({ pharmacy });
  },

  async create(req: AuthRequest, res: Response): Promise<void> {
    const pharmacy = await pharmacyService.createPharmacy(req.actor!.id, req.body);
    res.status(201).json({ pharmacy });
  },

  async update(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'pharmacy ID');
    const pharmacy = await pharmacyService.updatePharmacy(id, req.actor!.id, req.body);
    res.json({ pharmacy });
  },

  async approve(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'pharmacy ID');
    const pharmacy = await pharmacyService.approvePharmacy(id, req.actor!.id);
    res.json({ pharmacy });
  },

  async reject(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'pharmacy ID');
    const pharmacy = await pharmacyService.rejectPharmacy(id, req.actor!.id, req.body?.reason);
    res.json({ pharmacy });
  },

  async suspend(req: AuthRequest, res: Response): Promise<void> {
    const id = parsePositiveIntId(req.params['id'], 'pharmacy ID');
    const pharmacy = await pharmacyService.suspendPharmacy(id, req.actor!.id, req.body?.reason);
    res.json({ pharmacy });
  },
};
