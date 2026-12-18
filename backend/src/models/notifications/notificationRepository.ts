import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { notifications } from '../../db/schema.ts';
import type { UserRole } from '../../domain/rules.ts';

export interface NotificationInsertInput {
  recipientRole: UserRole;
  recipientId: number;
  type: string;
  title: string;
  message: string;
  referenceType?: string;
  referenceId?: number;
}

export const notificationRepository = {
  async insert(
    input: NotificationInsertInput,
    executor: Pick<typeof db, 'insert'> = db,
  ): Promise<void> {
    await executor.insert(notifications).values({
      recipientRole: input.recipientRole,
      recipientId: input.recipientId,
      type: input.type,
      title: input.title,
      message: input.message,
      referenceType: input.referenceType ?? null,
      referenceId: input.referenceId ?? null,
      isRead: false,
    });
  },

  async listByRecipient(recipientRole: UserRole, recipientId: number, limit = 60) {
    return db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.recipientRole, recipientRole),
          eq(notifications.recipientId, recipientId),
        ),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
  },

  async markReadById(id: number, recipientRole: UserRole, recipientId: number) {
    const updated = await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.id, id),
          eq(notifications.recipientRole, recipientRole),
          eq(notifications.recipientId, recipientId),
        ),
      )
      .returning();
    return updated[0] ?? null;
  },

  async markAllRead(recipientRole: UserRole, recipientId: number): Promise<void> {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.recipientRole, recipientRole),
          eq(notifications.recipientId, recipientId),
        ),
      );
  },
};
