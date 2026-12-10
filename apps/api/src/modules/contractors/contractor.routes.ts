import { Router } from 'express';
import {
  createContractorSchema,
  createInvoiceSchema,
  paginationSchema,
  submitProgressSchema,
} from '@rockfort/shared';
import * as controller from './contractor.controller';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant } from '../../middleware/tenant';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../common/utils/asyncHandler';

const router = Router();
router.use(authenticate, resolveTenant);

// Invoices (declared before "/:id" so the paths don't collide)
router.get('/invoices', authorize('contractor:read'), asyncHandler(controller.listInvoices));
router.post('/invoices', authorize('invoice:create'), validate(createInvoiceSchema), asyncHandler(controller.createInvoice));

// Contractor progress submission
router.post(
  '/progress',
  authorize('contractor:submit-progress'),
  validate(submitProgressSchema),
  asyncHandler(controller.progress),
);

// Contractor roster
router.get('/', authorize('contractor:read'), validate(paginationSchema, 'query'), asyncHandler(controller.list));
router.get('/:id', authorize('contractor:read'), asyncHandler(controller.getOne));
router.post('/', authorize('contractor:manage'), validate(createContractorSchema), asyncHandler(controller.create));
router.patch('/:id', authorize('contractor:manage'), validate(createContractorSchema.partial()), asyncHandler(controller.update));
router.delete('/:id', authorize('contractor:manage'), asyncHandler(controller.remove));

export const contractorRouter = router;
