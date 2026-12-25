import { type DbExecutor, pool } from '../../db/index.ts';
import type { UserRole } from '../../domain/rules.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import {
  notificationRepository,
  type NotificationInsertInput,
} from './notificationRepository.ts';

export type NotificationInput = NotificationInsertInput;

export async function createNotification(
  input: NotificationInput,
  executor: DbExecutor = pool,
): Promise<void> {
  await notificationRepository.insert(input, executor);
}

export const notificationService = {
  async listForActor(role: UserRole, actorId: number) {
    const rows = await notificationRepository.listByRecipient(role, actorId);
    const unreadCount = rows.filter((n) => !n.isRead).length;
    return { notifications: rows, unreadCount };
  },

  async markRead(id: number, role: UserRole, actorId: number) {
    const updated = await notificationRepository.markReadById(id, role, actorId);
    if (!updated) {
      throw new AppError(404, 'Notification not found');
    }
    return updated;
  },

  async markAllRead(role: UserRole, actorId: number) {
    await notificationRepository.markAllRead(role, actorId);
  },
};
