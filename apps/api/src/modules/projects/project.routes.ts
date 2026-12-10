import { Router } from 'express';
import { createProjectSchema, paginationSchema, updateProjectSchema } from '@rockfort/shared';
import * as controller from './project.controller';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant } from '../../middleware/tenant';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../common/utils/asyncHandler';

const router = Router();

// Every route is authenticated and tenant-scoped.
router.use(authenticate, resolveTenant);

router.get(
  '/',
  authorize('project:read'),
  validate(paginationSchema, 'query'),
  asyncHandler(controller.list),
);
router.get('/:id', authorize('project:read'), asyncHandler(controller.getOne));
router.post(
  '/',
  authorize('project:create'),
  validate(createProjectSchema),
  asyncHandler(controller.create),
);
router.patch(
  '/:id',
  authorize('project:update'),
  validate(updateProjectSchema),
  asyncHandler(controller.update),
);
router.delete('/:id', authorize('project:delete'), asyncHandler(controller.remove));

// Request completion of a milestone → opens a MILESTONE approval.
router.post(
  '/:id/milestones/:milestoneId/request-completion',
  authorize('task:update'),
  asyncHandler(controller.requestMilestone),
);

export const projectRouter = router;
