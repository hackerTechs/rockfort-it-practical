import { Types } from 'mongoose';
import {
  ApprovalStatus,
  ApprovalType,
  AuditAction,
  MaterialRequestStatus,
  NotificationType,
  SocketEvents,
  roleHasPermission,
  type ApprovalDecisionInput,
  type Permission,
} from '@rockfort/shared';
import { ApprovalModel, type ApprovalDoc } from './approval.model';
import { AppError } from '../../common/errors/AppError';
import type { RequestScope } from '../../common/scope';
import { paginate, type ListOptions } from '../../common/utils/queryBuilder';
import { recordActivity } from '../activity/activity.service';
import { notify } from '../notifications/notification.service';
import { emitToOrg } from '../../realtime/emit';
import {
  finalizeMaterialRequest,
  releaseMaterialRequest,
} from '../materials/material.service';
import { approveInvoice, rejectInvoice } from '../contractors/invoice.service';
import { completeMilestone } from '../projects/milestone.service';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;

/** Which permission a reviewer needs to act on each approval type. */
const PERMISSION_BY_TYPE: Record<ApprovalType, Permission> = {
  [ApprovalType.MATERIAL_REQUEST]: 'material:approve',
  [ApprovalType.CONTRACTOR_INVOICE]: 'invoice:approve',
  [ApprovalType.MILESTONE]: 'milestone:approve',
};

export async function listApprovals(
  scope: ReadScope,
  opts: Omit<ListOptions, 'filter'>,
  filters: { status?: string; type?: string } = {},
) {
  const filter: Record<string, unknown> = { ...scope.tenantFilter };
  if (filters.status) filter.status = filters.status;
  if (filters.type) filter.type = filters.type;
  return paginate(ApprovalModel, { ...opts, filter });
}

/**
 * Approve or reject a pending approval. The reviewer must hold the permission for
 * that approval's type (enforced here, not just at the route, because one route
 * serves all types). Side effects are dispatched per type, and the decision is
 * appended to an immutable history trail.
 */
export async function decide(scope: RequestScope, id: string, input: ApprovalDecisionInput) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest('Invalid approval id');

  const approval = await ApprovalModel.findOne({ _id: id, ...scope.tenantFilter });
  if (!approval) throw AppError.notFound('Approval not found');

  // Per-type authorization — prevents a role from bypassing a stage it may not act on.
  const needed = PERMISSION_BY_TYPE[approval.type as ApprovalType];
  if (!roleHasPermission(scope.user.role, needed)) {
    throw AppError.forbidden(`You are not permitted to decide ${approval.type} approvals`);
  }

  if (approval.status !== ApprovalStatus.PENDING) {
    throw AppError.conflict('This approval has already been decided');
  }

  if (input.action === 'APPROVE') {
    await dispatchApprove(approval, scope);
    approval.status = ApprovalStatus.APPROVED;
  } else {
    await dispatchReject(approval, scope);
    approval.status = ApprovalStatus.REJECTED;
  }

  approval.history.push({
    reviewerId: new Types.ObjectId(scope.user.id),
    reviewerName: scope.user.name,
    action: input.action,
    comment: input.comment ?? '',
    at: new Date(),
  });
  await approval.save();

  emitToOrg(String(scope.orgId), SocketEvents.APPROVAL_UPDATED, approval.toJSON());
  await notify({
    organizationId: scope.orgId,
    userId: approval.requestedBy,
    type: NotificationType.APPROVAL_DECIDED,
    title: `Request ${approval.status.toLowerCase()}`,
    message: `Your ${approval.type.replace('_', ' ').toLowerCase()} was ${approval.status.toLowerCase()}`,
    link: '/approvals',
  });
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: input.action === 'APPROVE' ? AuditAction.APPROVE : AuditAction.REJECT,
    resourceType: 'Approval',
    resourceId: approval._id,
    summary: `${input.action === 'APPROVE' ? 'Approved' : 'Rejected'} ${approval.type}`,
  });

  return approval.toJSON();
}

async function dispatchApprove(approval: ApprovalDoc, scope: RequestScope): Promise<void> {
  switch (approval.type) {
    case ApprovalType.MATERIAL_REQUEST:
      await finalizeMaterialRequest(scope.orgId, approval.resourceId);
      break;
    case ApprovalType.CONTRACTOR_INVOICE:
      await approveInvoice(scope.orgId, approval.resourceId);
      break;
    case ApprovalType.MILESTONE:
      await completeMilestone(scope.orgId, approval.resourceId);
      break;
  }
}

async function dispatchReject(approval: ApprovalDoc, scope: RequestScope): Promise<void> {
  switch (approval.type) {
    case ApprovalType.MATERIAL_REQUEST:
      await releaseMaterialRequest(scope.orgId, approval.resourceId, MaterialRequestStatus.REJECTED);
      break;
    case ApprovalType.CONTRACTOR_INVOICE:
      await rejectInvoice(scope.orgId, approval.resourceId);
      break;
    case ApprovalType.MILESTONE:
      // Nothing to roll back; the milestone simply stays incomplete.
      break;
  }
}
