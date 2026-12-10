import { Router } from 'express';
import { loginSchema, registerOrgSchema } from '@rockfort/shared';
import * as controller from './auth.controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { authRateLimit } from '../../middleware/rateLimit';
import { asyncHandler } from '../../common/utils/asyncHandler';

const router = Router();

router.post(
  '/register',
  authRateLimit,
  validate(registerOrgSchema),
  asyncHandler(controller.registerOrg),
);
router.post('/login', authRateLimit, validate(loginSchema), asyncHandler(controller.login));
router.post('/refresh', asyncHandler(controller.refresh));
router.post('/logout', authenticate, asyncHandler(controller.logout));
router.get('/me', authenticate, asyncHandler(controller.me));

export const authRouter = router;
