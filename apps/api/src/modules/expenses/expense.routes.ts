import { Router } from 'express';
import { createExpenseSchema } from '@rockfort/shared';
import * as controller from './expense.controller';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant } from '../../middleware/tenant';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../common/utils/asyncHandler';

const router = Router();
router.use(authenticate, resolveTenant);

router.get('/', authorize('budget:read'), asyncHandler(controller.list));
router.post('/', authorize('expense:manage'), validate(createExpenseSchema), asyncHandler(controller.create));

export const expenseRouter = router;
