import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.ts';
import { asyncHandler } from '../../middleware/errorHandler.ts';
import { validateBody } from '../../middleware/validate.ts';
import { customerProfileSchema, loginSchema, userController } from './userController.ts';

const router = Router();

router.post('/auth/register', asyncHandler(userController.register));
router.post(
  '/auth/login',
  validateBody(loginSchema, 'Valid email and password are required'),
  asyncHandler(userController.login),
);
router.post('/auth/logout', asyncHandler(userController.logout));
router.get('/auth/session', optionalAuth, asyncHandler(userController.session));
router.get('/auth/me', requireAuth, asyncHandler(userController.me));

router.get(
  '/users/profile',
  requireAuth,
  requireRole('CUSTOMER'),
  asyncHandler(userController.getProfile),
);
router.put(
  '/users/profile',
  requireAuth,
  requireRole('CUSTOMER'),
  validateBody(customerProfileSchema, 'Invalid profile data'),
  asyncHandler(userController.updateProfile),
);

export default router;
