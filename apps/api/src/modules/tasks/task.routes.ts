import { Router } from 'express';
import {
  addCommentSchema,
  createTaskSchema,
  moveTaskSchema,
  updateTaskSchema,
} from '@rockfort/shared';
import * as controller from './task.controller';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant } from '../../middleware/tenant';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../common/utils/asyncHandler';

const router = Router();
router.use(authenticate, resolveTenant);

router.get('/', authorize('task:read'), asyncHandler(controller.list));
router.get('/board/:projectId', authorize('task:read'), asyncHandler(controller.board));
router.post('/', authorize('task:create'), validate(createTaskSchema), asyncHandler(controller.create));
router.patch('/:id', authorize('task:update'), validate(updateTaskSchema), asyncHandler(controller.update));
router.post('/:id/move', authorize('task:update'), validate(moveTaskSchema), asyncHandler(controller.move));
router.post(
  '/:id/comments',
  authorize('task:comment'),
  validate(addCommentSchema),
  asyncHandler(controller.comment),
);
router.delete('/:id', authorize('task:delete'), asyncHandler(controller.remove));

export const taskRouter = router;
