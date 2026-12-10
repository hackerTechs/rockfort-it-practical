import { Types } from 'mongoose';
import {
  ApprovalStatus,
  ApprovalType,
  AuditAction,
  MilestoneStatus,
  NotificationType,
  Role,
} from '@rockfort/shared';
import { ProjectModel } from './project.model';
import { ApprovalModel } from '../approvals/approval.model';
import { UserModel } from '../users/user.model';
import { AppError } from '../../common/errors/AppError';
import type { RequestScope } from '../../common/scope';
import { assertProjectAccess } from '../../common/policy';
import { recordActivity } from '../activity/activity.service';
import { notifyMany } from '../notifications/notification.service';

/**
 * Request completion of a milestone → opens a MILESTONE approval. Completion is
 * only applied once an authorized reviewer approves it.
 */
export async function requestMilestoneCompletion(
  scope: RequestScope,
  projectId: string,
  milestoneId: string,
) {
  await assertProjectAccess(scope.user, projectId);
  const project = await ProjectModel.findOne({ _id: projectId, ...scope.tenantFilter });
  if (!project) throw AppError.notFound('Project not found');

  const milestone = project.phases
    .flatMap((p) => p.milestones)
    .find((m) => String(m._id) === milestoneId);
  if (!milestone) throw AppError.notFound('Milestone not found');
  if (milestone.status === MilestoneStatus.COMPLETED) {
    throw AppError.conflict('Milestone already completed');
  }

  // Avoid duplicate pending approvals for the same milestone.
  const existing = await ApprovalModel.findOne({
    organizationId: scope.orgId,
    resourceId: new Types.ObjectId(milestoneId),
    status: ApprovalStatus.PENDING,
  });
  if (existing) throw AppError.conflict('A completion request is already pending');

  const approval = await ApprovalModel.create({
    organizationId: scope.orgId,
    type: ApprovalType.MILESTONE,
    resourceId: new Types.ObjectId(milestoneId),
    projectId: project._id,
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
      title: 'Milestone completion requested',
      message: `${project.name}: ${milestone.name}`,
      link: '/approvals',
    },
  );
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.CREATE,
    resourceType: 'Milestone',
    resourceId: new Types.ObjectId(milestoneId),
    summary: `Requested completion of milestone "${milestone.name}"`,
  });
  return approval.toJSON();
}

/** Apply milestone completion (called by the approvals dispatcher on APPROVE). */
export async function completeMilestone(
  orgId: Types.ObjectId | string,
  milestoneId: Types.ObjectId | string,
): Promise<void> {
  const result = await ProjectModel.updateOne(
    { organizationId: orgId, 'phases.milestones._id': milestoneId },
    {
      $set: {
        'phases.$[].milestones.$[m].status': MilestoneStatus.COMPLETED,
        'phases.$[].milestones.$[m].completedAt': new Date(),
      },
    },
    { arrayFilters: [{ 'm._id': new Types.ObjectId(String(milestoneId)) }] },
  );
  if (result.matchedCount === 0) throw AppError.notFound('Milestone not found');
}
