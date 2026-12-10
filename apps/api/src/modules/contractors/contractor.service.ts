import { Types } from 'mongoose';
import {
  AuditAction,
  ContractorStatus,
  NotificationType,
  Role,
  type CreateContractorInput,
} from '@rockfort/shared';
import { ContractorModel } from './contractor.model';
import { AppError } from '../../common/errors/AppError';
import type { RequestScope } from '../../common/scope';
import { paginate, type ListOptions } from '../../common/utils/queryBuilder';
import { serializeDoc } from '../../common/utils/serialize';
import { assertProjectAccess } from '../../common/policy';
import { recordActivity } from '../activity/activity.service';
import { notifyMany } from '../notifications/notification.service';
import { UserModel } from '../users/user.model';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;
type ContractorInput = Omit<CreateContractorInput, never>;

/** A contractor is restricted to their own profile; others see the org roster. */
function ownContractorFilter(scope: ReadScope): Record<string, unknown> {
  if (scope.user.role === Role.CONTRACTOR) {
    return { userId: new Types.ObjectId(scope.user.id) };
  }
  return {};
}

export async function listContractors(scope: ReadScope, opts: Omit<ListOptions, 'filter'>) {
  return paginate(ContractorModel, {
    ...opts,
    searchFields: ['name', 'company', 'specialisation'],
    filter: { ...scope.tenantFilter, ...ownContractorFilter(scope) },
  });
}

export async function getContractor(scope: ReadScope, id: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest('Invalid contractor id');
  const contractor = await ContractorModel.findOne({
    _id: id,
    ...scope.tenantFilter,
    ...ownContractorFilter(scope),
  }).lean();
  if (!contractor) throw AppError.notFound('Contractor not found');
  return serializeDoc(contractor as unknown as Record<string, unknown>);
}

export async function createContractor(scope: RequestScope, input: ContractorInput) {
  const contractor = await ContractorModel.create({
    organizationId: scope.orgId,
    ...input,
    assignedProjects: (input.assignedProjects ?? []).map((p) => new Types.ObjectId(p)),
  });
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.CREATE,
    resourceType: 'Contractor',
    resourceId: contractor._id,
    summary: `Added contractor "${contractor.name}"`,
  });
  return contractor.toJSON();
}

export async function updateContractor(
  scope: RequestScope,
  id: string,
  input: Partial<ContractorInput>,
) {
  const update: Record<string, unknown> = { ...input };
  if (input.assignedProjects) {
    update.assignedProjects = input.assignedProjects.map((p) => new Types.ObjectId(p));
  }
  const contractor = await ContractorModel.findOneAndUpdate(
    { _id: id, ...scope.tenantFilter },
    { $set: update },
    { new: true },
  );
  if (!contractor) throw AppError.notFound('Contractor not found');
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.UPDATE,
    resourceType: 'Contractor',
    resourceId: contractor._id,
    summary: `Updated contractor "${contractor.name}"`,
  });
  return contractor.toJSON();
}

export async function deleteContractor(scope: RequestScope, id: string) {
  const contractor = await ContractorModel.findOneAndUpdate(
    { _id: id, ...scope.tenantFilter },
    { $set: { status: ContractorStatus.INACTIVE } },
    { new: true },
  );
  if (!contractor) throw AppError.notFound('Contractor not found');
}

/**
 * A contractor submits a progress update on a project they're assigned to. Kept
 * lightweight — recorded as an audit entry and surfaced to project managers.
 */
export async function submitProgress(
  scope: RequestScope,
  input: { projectId: string; note: string; percent?: number },
) {
  await assertProjectAccess(scope.user, input.projectId);
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.UPDATE,
    resourceType: 'Project',
    resourceId: new Types.ObjectId(input.projectId),
    summary: `Progress update from ${scope.user.name}${input.percent != null ? ` (${input.percent}%)` : ''}: ${input.note}`,
    metadata: { percent: input.percent },
  });
  const managers = await UserModel.find({
    organizationId: scope.orgId,
    role: { $in: [Role.ORG_ADMIN, Role.PROJECT_MANAGER] },
  })
    .select('_id')
    .lean();
  await notifyMany(
    managers.map((m) => m._id),
    {
      organizationId: scope.orgId,
      type: NotificationType.PROJECT_UPDATED,
      title: 'Contractor progress update',
      message: input.note,
      link: `/projects/${input.projectId}`,
    },
  );
  return { success: true };
}
