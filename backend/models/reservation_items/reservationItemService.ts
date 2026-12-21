import type { AuthenticatedActor } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import { pharmacyRepository } from '../pharmacies/pharmacyRepository.ts';
import { reservationRepository } from '../reservations/reservationRepository.ts';
import { reservationItemRepository } from './reservationItemRepository.ts';

export const reservationItemService = {
  async listByReservation(reservationId: number, actor: AuthenticatedActor) {
    const reservation = await reservationRepository.findById(reservationId);
    if (!reservation) throw new AppError(404, 'Reservation not found');

    if (actor.role === 'CUSTOMER' && reservation.userId !== actor.id) {
      throw new AppError(403, 'Access denied');
    }
    if (actor.role === 'PHARMACY_MANAGER') {
      const pharm = await pharmacyRepository.findById(reservation.pharmacyId);
      if (!pharm || pharm.managerId !== actor.id) {
        throw new AppError(403, 'Access denied');
      }
    }

    return reservationItemRepository.listByReservationId(reservationId);
  },
};
