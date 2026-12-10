import { Router } from 'express';
import type { Request, Response } from 'express';
import { ActivityLogModel } from './activity.model';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant, tenantFilter } from '../../middleware/tenant';
import { asyncHandler } from '../../common/utils/asyncHandler';
import { paginate } from '../../common/utils/queryBuilder';
import { ok } from '../../common/http';

const router = Router();
router.use(authenticate, resolveTenant);

router.get(
  '/',
  authorize('activity:read'),
  asyncHandler(async (req: Request, res: Response) => {
    const q = req.query as Record<string, string>;
    const filter: Record<string, unknown> = { ...tenantFilter(req) };
    if (q.resourceType) filter.resourceType = q.resourceType;
    if (q.resourceId) filter.resourceId = q.resourceId;
    ok(
      res,
      await paginate(ActivityLogModel, {
        page: Number(q.page) || 1,
        limit: Number(q.limit) || 20,
        sort: q.sort ?? '-createdAt',
        searchFields: ['summary', 'action', 'actorName'],
        search: q.search,
        filter,
      }),
    );
  }),
);

export const activityRouter = router;
