import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { notificationController } from './notificationController.ts';

const router = Router();

router.get('/notifications', requireAuth, asyncHandler(notificationController.list));
router.patch('/notifications/:id/read', requireAuth, asyncHandler(notificationController.markRead));
router.post(
  '/notifications/read-all',
  requireAuth,
  asyncHandler(notificationController.markAllRead),
);

export default router;
