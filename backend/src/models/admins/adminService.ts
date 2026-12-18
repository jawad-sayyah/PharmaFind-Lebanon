import { AppError } from '../../middleware/errorHandler.ts';
import { hashPassword, signSessionJwt } from '../../utils/crypto.ts';
import { pharmacyManagerRepository } from '../pharmacy_managers/pharmacyManagerRepository.ts';
import { userRepository } from '../users/userRepository.ts';
import { adminRepository } from './adminRepository.ts';

export const adminService = {
  async getAdminStatus(): Promise<{ claimed: boolean }> {
    const existing = await adminRepository.listAll();
    const hasConfiguredPasscode = Boolean(process.env['ADMIN_PASSCODE']?.trim());
    const hasClaimedAdmin = existing.some((a) => Boolean(a.passwordHash));
    return { claimed: hasConfiguredPasscode || hasClaimedAdmin };
  },

  async bootstrapAdmin(input: { email: string; fullName: string; password: string }) {
    const email = input.email.trim().toLowerCase();
    const existingAdmins = await adminRepository.listAll();
    const hasClaimed = existingAdmins.some((a) => Boolean(a.passwordHash));
    const hasEnvPasscode = Boolean(process.env['ADMIN_PASSCODE']?.trim());

    if (hasClaimed || hasEnvPasscode) {
      throw new AppError(409, 'Administrator account has already been claimed');
    }

    const [conflictUser, conflictMgr] = await Promise.all([
      userRepository.findByEmail(email),
      pharmacyManagerRepository.findByEmail(email),
    ]);
    if (conflictUser || conflictMgr) {
      throw new AppError(409, 'Email is already registered under another role');
    }

    const admin = await adminRepository.create({
      email,
      fullName: input.fullName.trim(),
      passwordHash: hashPassword(input.password),
    });

    const token = signSessionJwt({ sub: admin.id, role: 'ADMIN', email: admin.email });
    return {
      token,
      user: {
        id: admin.id,
        role: 'ADMIN' as const,
        email: admin.email,
        fullName: admin.fullName,
        isActive: admin.isActive,
      },
    };
  },

  async listUsers() {
    const [customers, managers] = await Promise.all([
      userRepository.listAccounts(),
      pharmacyManagerRepository.listAccounts(),
    ]);
    return { customers, managers };
  },

  async toggleAccountStatus(role: string, id: number, isActive: boolean) {
    if (role === 'CUSTOMER') {
      const updated = await userRepository.setActiveStatus(id, isActive);
      if (!updated) throw new AppError(404, 'Customer not found');
      return updated;
    }

    if (role === 'PHARMACY_MANAGER') {
      const updated = await pharmacyManagerRepository.setActiveStatus(id, isActive);
      if (!updated) throw new AppError(404, 'Pharmacy manager not found');
      return updated;
    }

    throw new AppError(400, 'Unsupported role');
  },

  async listAllPharmacies() {
    return adminRepository.listAllPharmaciesWithManager();
  },

  async getReports() {
    return adminRepository.getReportsData();
  },
};
