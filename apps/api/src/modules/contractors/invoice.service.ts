import { Types } from 'mongoose';
import {
  ApprovalStatus,
  ApprovalType,
  AuditAction,
  ExpenseType,
  InvoiceStatus,
  NotificationType,
  Role,
} from '@rockfort/shared';
import { InvoiceModel, type InvoiceDoc } from './invoice.model';
import { ContractorModel } from './contractor.model';
import { ApprovalModel } from '../approvals/approval.model';
import { UserModel } from '../users/user.model';
import { AppError } from '../../common/errors/AppError';
import type { RequestScope } from '../../common/scope';
import { paginate, type ListOptions } from '../../common/utils/queryBuilder';
import { addExpense } from '../expenses/expense.service';
import { recordActivity } from '../activity/activity.service';
import { notify, notifyMany } from '../notifications/notification.service';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;

// Zod schema isn't exported with this exact name in shared; define the input type.
type CreateInvoiceBody = {
  contractorId: string;
  projectId: string;
  amount: number;
  description?: string;
};

export async function listInvoices(scope: ReadScope, opts: Omit<ListOptions, 'filter'>) {
  // A contractor sees only their own invoices.
  const filter: Record<string, unknown> = { ...scope.tenantFilter };
  if (scope.user.role === Role.CONTRACTOR) {
    const contractor = await ContractorModel.findOne({
      organizationId: scope.user.organizationId,
      userId: new Types.ObjectId(scope.user.id),
    })
      .select('_id')
      .lean();
    filter.contractorId = contractor?._id ?? new Types.ObjectId(); // no match if unlinked
  }
  return paginate(InvoiceModel, { ...opts, filter, populate: ['contractorId', 'projectId'] });
}

/** A contractor submits an invoice → creates the invoice and opens an approval. */
export async function createInvoice(scope: RequestScope, input: CreateInvoiceBody) {
  const contractor = await ContractorModel.findOne({
    _id: input.contractorId,
    ...scope.tenantFilter,
  });
  if (!contractor) throw AppError.notFound('Contractor not found');

  // If the caller is a contractor, they may only invoice as themselves.
  if (scope.user.role === Role.CONTRACTOR && String(contractor.userId) !== scope.user.id) {
    throw AppError.forbidden('You can only submit invoices for your own profile');
  }

  const invoice = await InvoiceModel.create({
    organizationId: scope.orgId,
    contractorId: contractor._id,
    projectId: new Types.ObjectId(input.projectId),
    amount: input.amount,
    description: input.description ?? '',
    status: InvoiceStatus.SUBMITTED,
  });

  await ApprovalModel.create({
    organizationId: scope.orgId,
    type: ApprovalType.CONTRACTOR_INVOICE,
    resourceId: invoice._id,
    projectId: new Types.ObjectId(input.projectId),
    status: ApprovalStatus.PENDING,
    requestedBy: new Types.ObjectId(scope.user.id),
    history: [],
  });

  const approvers = await UserModel.find({
    organizationId: scope.orgId,
    role: { $in: [Role.ORG_ADMIN, Role.PROJECT_MANAGER] },
  })
    .select('_id')
    .lean();
  await notifyMany(
    approvers.map((a) => a._id),
    {
      organizationId: scope.orgId,
      type: NotificationType.APPROVAL_REQUESTED,
      title: 'Invoice awaiting approval',
      message: `${contractor.name}: ${input.amount}`,
      link: '/approvals',
    },
  );
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.CREATE,
    resourceType: 'Invoice',
    resourceId: invoice._id,
    summary: `Submitted invoice for ${input.amount}`,
  });
  return invoice.toJSON();
}

/** Approve an invoice → mark APPROVED and book the expense against the project. */
export async function approveInvoice(
  orgId: Types.ObjectId | string,
  invoiceId: Types.ObjectId | string,
): Promise<InvoiceDoc> {
  const invoice = await InvoiceModel.findOne({ _id: invoiceId, organizationId: orgId });
  if (!invoice) throw AppError.notFound('Invoice not found');
  if (invoice.status !== InvoiceStatus.SUBMITTED) {
    throw AppError.conflict('Invoice is not awaiting approval');
  }
  invoice.status = InvoiceStatus.APPROVED;
  await invoice.save();

  await addExpense({
    orgId,
    projectId: invoice.projectId,
    type: ExpenseType.CONTRACTOR_PAYMENT,
    amount: invoice.amount,
    description: `Invoice ${invoice.id}`,
    sourceRef: invoice._id,
  });
  return invoice;
}

export async function rejectInvoice(
  orgId: Types.ObjectId | string,
  invoiceId: Types.ObjectId | string,
): Promise<InvoiceDoc> {
  const invoice = await InvoiceModel.findOneAndUpdate(
    { _id: invoiceId, organizationId: orgId, status: InvoiceStatus.SUBMITTED },
    { $set: { status: InvoiceStatus.REJECTED } },
    { new: true },
  );
  if (!invoice) throw AppError.conflict('Invoice is not awaiting approval');
  await notify({
    organizationId: orgId,
    userId: invoice.contractorId,
    type: NotificationType.APPROVAL_DECIDED,
    title: 'Invoice rejected',
    message: `Invoice for ${invoice.amount} was rejected`,
  });
  return invoice;
}
