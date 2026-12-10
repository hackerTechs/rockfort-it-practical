import { Router } from 'express';
import {
  createMaterialRequestSchema,
  createMaterialSchema,
  paginationSchema,
  stockAdjustmentSchema,
} from '@rockfort/shared';
import * as controller from './material.controller';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant } from '../../middleware/tenant';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../common/utils/asyncHandler';

const router = Router();
router.use(authenticate, resolveTenant);

// Inventory
router.get('/', authorize('material:read'), validate(paginationSchema, 'query'), asyncHandler(controller.list));
router.post('/', authorize('material:manage'), validate(createMaterialSchema), asyncHandler(controller.create));
router.post(
  '/:id/adjust',
  authorize('material:manage'),
  validate(stockAdjustmentSchema),
  asyncHandler(controller.adjust),
);

// Requests (engineers request; managers/admins approve via the approvals module)
router.get('/requests/all', authorize('material:read'), asyncHandler(controller.listRequests));
router.post(
  '/requests',
  authorize('material:request'),
  validate(createMaterialRequestSchema),
  asyncHandler(controller.requestMaterial),
);
router.post('/requests/:id/cancel', authorize('material:request'), asyncHandler(controller.cancelRequest));

export const materialRouter = router;
