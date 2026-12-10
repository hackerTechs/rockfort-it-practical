import { Router } from 'express';
import type { Request, Response } from 'express';
import { getDashboard } from './dashboard.service';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant } from '../../middleware/tenant';
import { buildReadScope } from '../../common/scope';
import { asyncHandler } from '../../common/utils/asyncHandler';
import { ok } from '../../common/http';

const router = Router();
router.use(authenticate, resolveTenant);

router.get(
  '/',
  authorize('dashboard:read'),
  asyncHandler(async (req: Request, res: Response) => {
    ok(res, await getDashboard(buildReadScope(req)));
  }),
);

export const dashboardRouter = router;
