import fs from 'node:fs/promises';
import type { AuthenticatedActor } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { ensurePrivateUploadDir, getMaxUploadBytes } from '../../utils/storage.ts';
import { reservationRepository } from './reservationRepository.ts';

export function getReservationExpiryMinutes(): number {
  const parsed = Number(process.env['RESERVATION_EXPIRY_MINUTES']);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 120;
}

let isExpirationRunning = false;

export async function processExpiredReservations(): Promise<number> {
  if (isExpirationRunning) return 0;
  isExpirationRunning = true;

  try {
    return await reservationRepository.expirePendingReservationsAtomic();
  } catch (err) {
    console.error('Error processing expired reservations:', err);
    return 0;
  } finally {
    isExpirationRunning = false;
  }
}

export function startExpirationScheduler(intervalMs = 60000): NodeJS.Timeout {
  return setInterval(() => {
    void processExpiredReservations();
  }, intervalMs);
}

export const reservationService = {
  async createReservation(
    customerId: number,
    input: {
      pharmacyId: number;
      customerNotes?: string;
      items: Array<{ inventoryId: number; quantity: number }>;
    },
    files: Express.Multer.File[],
  ) {
    const qtyByInventory = new Map<number, number>();
    for (const item of input.items) {
      qtyByInventory.set(
        item.inventoryId,
        (qtyByInventory.get(item.inventoryId) ?? 0) + item.quantity,
      );
    }
    const sortedInventoryIds = Array.from(qtyByInventory.keys()).sort((a, b) => a - b);

    const fileByInventoryId = new Map<number, Express.Multer.File>();
    for (const f of files) {
      if (f.fieldname.startsWith('file_')) {
        const invId = Number(f.fieldname.slice('file_'.length));
        if (Number.isInteger(invId)) {
          fileByInventoryId.set(invId, f);
        }
      }
    }

    ensurePrivateUploadDir();
    const writtenFiles: string[] = [];

    try {
      const outcome = await reservationRepository.createReservationAtomic({
        customerId,
        pharmacyId: input.pharmacyId,
        customerNotes: input.customerNotes?.trim() || null,
        sortedInventoryIds,
        qtyByInventory,
        fileByInventoryId,
        maxBytes: getMaxUploadBytes(),
        expiryMinutes: getReservationExpiryMinutes(),
        writtenFilesOut: writtenFiles,
      });

      if (outcome.status !== 201) {
        await Promise.all(writtenFiles.map((f) => fs.unlink(f).catch(() => undefined)));
        throw new AppError(outcome.status, outcome.error);
      }

      return outcome.reservation;
    } catch (err) {
      await Promise.all(writtenFiles.map((f) => fs.unlink(f).catch(() => undefined)));
      throw err;
    }
  },

  async listReservations(actor: AuthenticatedActor, statusFilter: string | null) {
    let resRows = [];
    if (actor.role === 'CUSTOMER') {
      resRows = await reservationRepository.listByCustomer(actor.id, statusFilter);
    } else if (actor.role === 'PHARMACY_MANAGER') {
      const pharmIds = await reservationRepository.listManagerPharmacyIds(actor.id);
      if (pharmIds.length === 0) return [];
      resRows = await reservationRepository.listByPharmacyIds(pharmIds, statusFilter);
    } else {
      resRows = await reservationRepository.listAll(statusFilter);
    }

    return reservationRepository.hydrateReservations(resRows);
  },

  async getReservationById(id: number, actor: AuthenticatedActor) {
    const reservation = await reservationRepository.findById(id);
    if (!reservation) throw new AppError(404, 'Reservation not found');

    if (actor.role === 'CUSTOMER' && reservation.userId !== actor.id) {
      throw new AppError(403, 'Access denied');
    }
    if (actor.role === 'PHARMACY_MANAGER') {
      const pharm = await reservationRepository.findPharmacyById(reservation.pharmacyId);
      if (!pharm || pharm.managerId !== actor.id) {
        throw new AppError(403, 'Access denied');
      }
    }

    const hydrated = await reservationRepository.hydrateReservations([reservation]);
    return hydrated[0];
  },

  async cancelReservation(id: number, actor: AuthenticatedActor) {
    const result = await reservationRepository.cancelReservationAtomic(id, actor.role, actor.id);
    if (result.status !== 200) throw new AppError(result.status, result.error);
    return result.reservation;
  },

  async confirmReservation(id: number, managerId: number) {
    const result = await reservationRepository.confirmReservationAtomic(id, managerId);
    if (result.status !== 200) throw new AppError(result.status, result.error);
    return result.reservation;
  },

  async rejectReservation(id: number, managerId: number, rawReason?: string) {
    const reason =
      typeof rawReason === 'string' && rawReason.trim().length >= 3
        ? rawReason.trim()
        : 'Rejected by pharmacy';
    const result = await reservationRepository.rejectReservationAtomic(id, managerId, reason);
    if (result.status !== 200) throw new AppError(result.status, result.error);
    return result.reservation;
  },

  async markReadyForPickup(id: number, managerId: number) {
    const result = await reservationRepository.markReadyAtomic(id, managerId);
    if (result.status !== 200) throw new AppError(result.status, result.error);
    return result.reservation;
  },

  async confirmPickup(id: number, managerId: number) {
    const result = await reservationRepository.pickupReservationAtomic(id, managerId);
    if (result.status !== 200) throw new AppError(result.status, result.error);
    return result.reservation;
  },
};
