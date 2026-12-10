import { Types } from 'mongoose';
import {
  AuditAction,
  type CreateProjectInput,
  TaskStatus,
} from '@rockfort/shared';
import { ProjectModel } from './project.model';
import { TaskModel } from '../tasks/task.model';
import { AppError } from '../../common/errors/AppError';
import { paginate, type ListOptions } from '../../common/utils/queryBuilder';
import { serializeDoc } from '../../common/utils/serialize';
import {
  assertProjectAccess,
  projectScopeFilter,
} from '../../common/policy';
import { recordActivity } from '../activity/activity.service';
import { notifyMany } from '../notifications/notification.service';
import { NotificationType } from '@rockfort/shared';
import type { RequestScope } from '../../common/scope';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;
type Scope = RequestScope;

export async function listProjects(scope: ReadScope, opts: Omit<ListOptions, 'filter'>) {
  const accessFilter = await projectScopeFilter(scope.user, '_id');
  return paginate(ProjectModel, {
    ...opts,
    searchFields: ['name', 'location', 'description'],
    filter: { ...scope.tenantFilter, ...accessFilter },
  });
}

export async function getProject(scope: ReadScope, id: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest('Invalid project id');
  const project = await ProjectModel.findOne({ _id: id, ...scope.tenantFilter }).lean();
  if (!project) throw AppError.notFound('Project not found');
  await assertProjectAccess(scope.user, project._id);
  return serializeDoc(project as unknown as Record<string, unknown>);
}

export async function createProject(scope: Scope, input: CreateProjectInput) {
  if (input.expectedCompletionDate <= input.startDate) {
    throw AppError.badRequest('Expected completion date must be after the start date');
  }
  const project = await ProjectModel.create({
    ...input,
    organizationId: scope.orgId,
  });

  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.CREATE,
    resourceType: 'Project',
    resourceId: project._id,
    summary: `Created project "${project.name}"`,
  });

  // Notify the assigned team + manager.
  await notifyMany([project.managerId, ...project.team], {
    organizationId: scope.orgId,
    type: NotificationType.PROJECT_UPDATED,
    title: 'Added to a project',
    message: `You were assigned to "${project.name}"`,
    link: `/projects/${project.id}`,
  });

  return project.toJSON();
}

export async function updateProject(scope: Scope, id: string, input: Partial<CreateProjectInput>) {
  await getProject(scope, id); // tenant + access check
  const project = await ProjectModel.findOneAndUpdate(
    { _id: id, ...scope.tenantFilter },
    { $set: input },
    { new: true },
  );
  if (!project) throw AppError.notFound('Project not found');

  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.UPDATE,
    resourceType: 'Project',
    resourceId: project._id,
    summary: `Updated project "${project.name}"`,
  });
  return project.toJSON();
}

export async function deleteProject(scope: Scope, id: string) {
  const project = await ProjectModel.findOneAndDelete({ _id: id, ...scope.tenantFilter });
  if (!project) throw AppError.notFound('Project not found');
  await TaskModel.deleteMany({ projectId: project._id });
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.DELETE,
    resourceType: 'Project',
    resourceId: project._id,
    summary: `Deleted project "${project.name}"`,
  });
}

/**
 * Recompute and persist a project's progress as the share of its tasks that are
 * DONE. Called whenever tasks change so the dashboard stays accurate without a
 * join at read time.
 */
export async function recomputeProjectProgress(projectId: Types.ObjectId | string): Promise<void> {
  const [total, done] = await Promise.all([
    TaskModel.countDocuments({ projectId }),
    TaskModel.countDocuments({ projectId, status: TaskStatus.DONE }),
  ]);
  const progress = total === 0 ? 0 : Math.round((done / total) * 100);
  await ProjectModel.updateOne({ _id: projectId }, { $set: { progress } });
}
