import { Router } from 'express';
import { approvalDecisionSchema } from '@rockfort/shared';
import * as controller from './approval.controller';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant } from '../../middleware/tenant';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../common/utils/asyncHandler';

const router = Router();
router.use(authenticate, resolveTenant);

router.get('/', authorize('approval:read'), asyncHandler(controller.list));
// A single decision route serves all approval types; per-type permission is
// enforced inside the service so no role can act on a stage it may not touch.
router.post('/:id/decision', validate(approvalDecisionSchema), asyncHandler(controller.decide));

export const approvalRouter = router;
