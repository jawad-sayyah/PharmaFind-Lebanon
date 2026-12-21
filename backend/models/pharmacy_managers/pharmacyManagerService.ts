import { z } from 'zod';
import { AppError } from '../../middleware/errorHandler.ts';
import { hashPassword, signSessionJwt } from '../../utils/crypto.ts';
import { adminRepository } from '../admins/adminRepository.ts';
import { userRepository } from '../users/userRepository.ts';
import { pharmacyManagerRepository } from './pharmacyManagerRepository.ts';

export const registerManagerSchema = z.object({
  role: z.literal('PHARMACY_MANAGER'),
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30),
  licenseNumber: z.string().min(3).max(60),
});

export const pharmacyManagerService = {
  async registerManager(input: {
    email: string;
    password: string;
    fullName: string;
    phone: string;
    licenseNumber: string;
  }) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const [u, m, a] = await Promise.all([
      userRepository.findByEmail(normalizedEmail),
      pharmacyManagerRepository.findByEmail(normalizedEmail),
      adminRepository.findByEmail(normalizedEmail),
    ]);
    if (u || m || a) {
      throw new AppError(409, 'An account with this email already exists');
    }

    const mgr = await pharmacyManagerRepository.create({
      email: normalizedEmail,
      passwordHash: hashPassword(input.password),
      fullName: input.fullName.trim(),
      phone: input.phone.trim(),
      licenseNumber: input.licenseNumber.trim(),
    });

    const token = signSessionJwt({ sub: mgr.id, role: 'PHARMACY_MANAGER', email: mgr.email });
    return {
      token,
      user: {
        id: mgr.id,
        role: 'PHARMACY_MANAGER' as const,
        email: mgr.email,
        fullName: mgr.fullName,
        phone: mgr.phone,
        licenseNumber: mgr.licenseNumber,
        isActive: mgr.isActive,
      },
    };
  },

  async getProfile(id: number) {
    const m = await pharmacyManagerRepository.findById(id);
    if (!m) throw new AppError(404, 'Pharmacy manager not found');
    return {
      id: m.id,
      email: m.email,
      fullName: m.fullName,
      phone: m.phone,
      licenseNumber: m.licenseNumber,
      isActive: m.isActive,
      createdAt: m.createdAt,
    };
  },

  async updateProfile(
    id: number,
    data: { fullName: string; phone: string; licenseNumber: string },
  ) {
    const m = await pharmacyManagerRepository.updateProfile(id, {
      fullName: data.fullName.trim(),
      phone: data.phone.trim(),
      licenseNumber: data.licenseNumber.trim(),
    });
    if (!m) throw new AppError(404, 'Pharmacy manager not found');
    return {
      id: m.id,
      email: m.email,
      fullName: m.fullName,
      phone: m.phone,
      licenseNumber: m.licenseNumber,
      isActive: m.isActive,
    };
  },
};
