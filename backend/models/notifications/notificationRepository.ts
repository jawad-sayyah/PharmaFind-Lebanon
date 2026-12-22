import { type DbExecutor, pool } from '../../db/index.ts';
import { mapNotification } from '../../db/schema.ts';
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
    executor: DbExecutor = pool,
  ): Promise<void> {
    await executor.query(
      `INSERT INTO notifications (
         recipient_role, recipient_id, type, title, message,
         reference_type, reference_id, is_read
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, false)`,
      [
        input.recipientRole,
        input.recipientId,
        input.type,
        input.title,
        input.message,
        input.referenceType ?? null,
        input.referenceId ?? null,
      ],
    );
  },

  async listByRecipient(recipientRole: UserRole, recipientId: number, limit = 60) {
    const res = await pool.query(
      `SELECT *
       FROM notifications
       WHERE recipient_role = $1 AND recipient_id = $2
       ORDER BY created_at DESC
       LIMIT $3`,
      [recipientRole, recipientId, limit],
    );
    return res.rows.map(mapNotification);
  },

  async markReadById(id: number, recipientRole: UserRole, recipientId: number) {
    const res = await pool.query(
      `UPDATE notifications
       SET is_read = true
       WHERE id = $1 AND recipient_role = $2 AND recipient_id = $3
       RETURNING *`,
      [id, recipientRole, recipientId],
    );
    return res.rows[0] ? mapNotification(res.rows[0]) : null;
  },

  async markAllRead(recipientRole: UserRole, recipientId: number): Promise<void> {
    await pool.query(
      `UPDATE notifications
       SET is_read = true
       WHERE recipient_role = $1 AND recipient_id = $2`,
      [recipientRole, recipientId],
    );
  },
};
