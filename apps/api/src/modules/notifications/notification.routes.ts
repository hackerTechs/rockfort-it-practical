import { Router } from 'express';
import type { Request, Response } from 'express';
import * as service from './notification.service';
import { authenticate } from '../../middleware/auth';
import { asyncHandler } from '../../common/utils/asyncHandler';
import { ok, noContent } from '../../common/http';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const q = req.query as Record<string, string>;
    ok(
      res,
      await service.listForUser(req.user!.id, {
        page: Number(q.page) || 1,
        limit: Number(q.limit) || 20,
        unreadOnly: q.unreadOnly === 'true',
      }),
    );
  }),
);

router.post(
  '/:id/read',
  asyncHandler(async (req: Request, res: Response) => {
    await service.markRead(req.user!.id, req.params.id);
    noContent(res);
  }),
);

router.post(
  '/read-all',
  asyncHandler(async (req: Request, res: Response) => {
    await service.markAllRead(req.user!.id);
    noContent(res);
  }),
);

export const notificationRouter = router;
