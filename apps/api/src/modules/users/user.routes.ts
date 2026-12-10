import { Router } from 'express';
import type { Request, Response } from 'express';
import { createUserSchema, paginationSchema } from '@rockfort/shared';
import * as service from './user.service';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant } from '../../middleware/tenant';
import { validate } from '../../middleware/validate';
import { buildReadScope, buildScope } from '../../common/scope';
import { asyncHandler } from '../../common/utils/asyncHandler';
import { ok, created } from '../../common/http';

const router = Router();
router.use(authenticate, resolveTenant);

router.get(
  '/',
  authorize('user:read'),
  validate(paginationSchema, 'query'),
  asyncHandler(async (req: Request, res: Response) => {
    const q = req.query as Record<string, string>;
    ok(
      res,
      await service.listUsers(buildReadScope(req), {
        page: Number(q.page) || 1,
        limit: Number(q.limit) || 20,
        search: q.search,
        sort: q.sort,
        role: q.role,
      }),
    );
  }),
);

router.post(
  '/',
  authorize('user:manage'),
  validate(createUserSchema),
  asyncHandler(async (req: Request, res: Response) => {
    created(res, await service.createUser(buildScope(req), req.body));
  }),
);

router.post(
  '/:id/deactivate',
  authorize('user:manage'),
  asyncHandler(async (req: Request, res: Response) => {
    ok(res, await service.deactivateUser(buildScope(req), req.params.id));
  }),
);

export const userRouter = router;
