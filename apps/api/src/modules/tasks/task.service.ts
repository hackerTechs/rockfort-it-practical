import { Types } from 'mongoose';
import {
  AuditAction,
  NotificationType,
  SocketEvents,
  TaskStatus,
  initialRank,
  rankBetween,
  type CreateTaskInput,
  type MoveTaskInput,
} from '@rockfort/shared';
import { TaskModel, type TaskDoc } from './task.model';
import { AppError } from '../../common/errors/AppError';
import type { RequestScope } from '../../common/scope';
import { assertProjectAccess, projectScopeFilter } from '../../common/policy';
import { recomputeProjectProgress } from '../projects/project.service';
import { serializeList } from '../../common/utils/serialize';
import { recordActivity } from '../activity/activity.service';
import { notifyMany } from '../notifications/notification.service';
import { emitToProject } from '../../realtime/emit';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;

/** Tasks of a project (board view), ordered by column then rank. */
export async function listTasksByProject(scope: ReadScope, projectId: string) {
  if (!Types.ObjectId.isValid(projectId)) throw AppError.badRequest('Invalid project id');
  await assertProjectAccess(scope.user, projectId);
  const tasks = await TaskModel.find({ ...scope.tenantFilter, projectId })
    .sort({ status: 1, rank: 1 })
    .lean();
  return serializeList(tasks as unknown as Record<string, unknown>[]);
}

/** Flat, filterable, paginated task search across the user's accessible projects. */
export async function searchTasks(
  scope: ReadScope,
  opts: { page: number; limit: number; search?: string; sort?: string; status?: string; projectId?: string },
) {
  const accessFilter = await projectScopeFilter(scope.user);
  const filter: Record<string, unknown> = { ...scope.tenantFilter, ...accessFilter };
  if (opts.status) filter.status = opts.status;
  if (opts.projectId && Types.ObjectId.isValid(opts.projectId)) filter.projectId = opts.projectId;

  const { paginate } = await import('../../common/utils/queryBuilder');
  return paginate(TaskModel, {
    page: opts.page,
    limit: opts.limit,
    search: opts.search,
    sort: opts.sort,
    searchFields: ['title', 'description'],
    filter,
  });
}

async function assertDependenciesValid(
  orgFilter: Record<string, unknown>,
  taskId: Types.ObjectId | null,
  deps: Types.ObjectId[],
): Promise<void> {
  if (deps.length === 0) return;

  // All dependencies must exist within the same tenant.
  const found = await TaskModel.find({ ...orgFilter, _id: { $in: deps } })
    .select('_id')
    .lean();
  if (found.length !== new Set(deps.map(String)).size) {
    throw AppError.badRequest('One or more dependencies do not exist');
  }

  if (taskId) {
    if (deps.some((d) => d.equals(taskId))) {
      throw AppError.badRequest('A task cannot depend on itself');
    }
    if (await wouldCreateCycle(orgFilter, taskId, deps)) {
      throw AppError.badRequest('These dependencies would create a cycle');
    }
  }
}

/**
 * Detect whether making `taskId` depend on `newDeps` introduces a cycle, by
 * walking the dependency graph forward from each new dependency and checking
 * whether `taskId` is reachable.
 */
async function wouldCreateCycle(
  orgFilter: Record<string, unknown>,
  taskId: Types.ObjectId,
  newDeps: Types.ObjectId[],
): Promise<boolean> {
  const target = taskId.toString();
  const visited = new Set<string>();
  let frontier = newDeps.map(String);

  while (frontier.length) {
    if (frontier.includes(target)) return true;
    const toExpand = frontier.filter((id) => !visited.has(id));
    toExpand.forEach((id) => visited.add(id));
    if (toExpand.length === 0) break;

    const docs = await TaskModel.find({
      ...orgFilter,
      _id: { $in: toExpand.map((id) => new Types.ObjectId(id)) },
    })
      .select('dependencies')
      .lean();
    frontier = docs.flatMap((d) => (d.dependencies ?? []).map(String));
  }
  return false;
}

export async function createTask(scope: RequestScope, input: CreateTaskInput) {
  await assertProjectAccess(scope.user, input.projectId);

  const deps = (input.dependencies ?? []).map((d) => new Types.ObjectId(d));
  await assertDependenciesValid(scope.tenantFilter, null, deps);

  // Append to the end of the target column.
  const last = await TaskModel.findOne({
    ...scope.tenantFilter,
    projectId: input.projectId,
    status: input.status,
  })
    .sort({ rank: -1 })
    .select('rank')
    .lean();
  const rank = last ? rankBetween(last.rank, null) : initialRank();

  const task = await TaskModel.create({
    organizationId: scope.orgId,
    projectId: new Types.ObjectId(input.projectId),
    phaseId: input.phaseId ? new Types.ObjectId(input.phaseId) : null,
    title: input.title,
    description: input.description,
    priority: input.priority,
    status: input.status,
    assignees: input.assignees.map((a) => new Types.ObjectId(a)),
    dueDate: input.dueDate ?? null,
    dependencies: deps,
    rank,
  });

  await afterTaskMutation(scope, task, SocketEvents.TASK_CREATED, AuditAction.CREATE, `Created task "${task.title}"`);
  await notifyMany(task.assignees, {
    organizationId: scope.orgId,
    type: NotificationType.TASK_ASSIGNED,
    title: 'New task assigned',
    message: task.title,
    link: `/projects/${task.projectId}/board`,
  });
  return task.toJSON();
}

/**
 * Update a task with optimistic concurrency. The caller sends the `version` it
 * last saw; the update only applies if it still matches, otherwise a 409 tells
 * the client to refetch. This is how simultaneous edits are reconciled.
 */
export async function updateTask(
  scope: RequestScope,
  id: string,
  input: Record<string, unknown> & { version: number },
) {
  const existing = await findTaskInScope(scope, id);

  const update: Record<string, unknown> = {};
  for (const key of ['title', 'description', 'priority', 'dueDate'] as const) {
    if (input[key] !== undefined) update[key] = input[key];
  }
  if (input.assignees !== undefined) {
    update.assignees = (input.assignees as string[]).map((a) => new Types.ObjectId(a));
  }
  if (input.dependencies !== undefined) {
    const deps = (input.dependencies as string[]).map((d) => new Types.ObjectId(d));
    await assertDependenciesValid(scope.tenantFilter, existing._id, deps);
    update.dependencies = deps;
  }

  const task = await TaskModel.findOneAndUpdate(
    { _id: id, ...scope.tenantFilter, version: input.version },
    { $set: update, $inc: { version: 1 } },
    { new: true },
  );
  if (!task) throw conflictOrNotFound(existing, input.version);

  await afterTaskMutation(scope, task, SocketEvents.TASK_UPDATED, AuditAction.UPDATE, `Updated task "${task.title}"`);
  return task.toJSON();
}

/**
 * Move a task between columns / reorder within a column. Enforces the dependency
 * rule: a task may not enter DONE while any prerequisite is unfinished.
 */
export async function moveTask(scope: RequestScope, id: string, input: MoveTaskInput) {
  const existing = await findTaskInScope(scope, id);

  if (input.status === TaskStatus.DONE) {
    await assertDependenciesComplete(scope.tenantFilter, existing);
  }

  const rank = rankBetween(input.beforeRank ?? null, input.afterRank ?? null);

  const task = await TaskModel.findOneAndUpdate(
    { _id: id, ...scope.tenantFilter, version: input.version },
    { $set: { status: input.status, rank }, $inc: { version: 1 } },
    { new: true },
  );
  if (!task) throw conflictOrNotFound(existing, input.version);

  await afterTaskMutation(
    scope,
    task,
    SocketEvents.TASK_MOVED,
    AuditAction.STATUS_CHANGE,
    `Moved task "${task.title}" to ${task.status}`,
  );
  return task.toJSON();
}

/** Guard used before marking a task DONE. */
async function assertDependenciesComplete(
  orgFilter: Record<string, unknown>,
  task: TaskDoc,
): Promise<void> {
  if (!task.dependencies?.length) return;
  const unfinished = await TaskModel.countDocuments({
    ...orgFilter,
    _id: { $in: task.dependencies },
    status: { $ne: TaskStatus.DONE },
  });
  if (unfinished > 0) {
    throw AppError.unprocessable(
      'Cannot complete this task: one or more prerequisite tasks are not done',
      { unfinishedDependencies: unfinished },
    );
  }
}

export async function addComment(scope: RequestScope, id: string, body: string) {
  const existing = await findTaskInScope(scope, id);
  const comment = {
    authorId: new Types.ObjectId(scope.user.id),
    authorName: scope.user.name,
    body,
  };
  const task = await TaskModel.findOneAndUpdate(
    { _id: id, ...scope.tenantFilter },
    { $push: { comments: comment } },
    { new: true },
  );
  if (!task) throw AppError.notFound('Task not found');

  emitToProject(String(task.projectId), SocketEvents.COMMENT_ADDED, {
    taskId: task.id,
    comment: task.comments[task.comments.length - 1],
  });
  // Notify other assignees of the discussion.
  await notifyMany(
    existing.assignees.filter((a) => String(a) !== scope.user.id),
    {
      organizationId: scope.orgId,
      type: NotificationType.COMMENT_ADDED,
      title: 'New comment',
      message: `${scope.user.name} commented on "${task.title}"`,
      link: `/projects/${task.projectId}/board`,
    },
  );
  return task.toJSON();
}

export async function deleteTask(scope: RequestScope, id: string) {
  const task = await TaskModel.findOneAndDelete({ _id: id, ...scope.tenantFilter });
  if (!task) throw AppError.notFound('Task not found');
  // Remove this task from any other task's dependency list.
  await TaskModel.updateMany(
    { ...scope.tenantFilter, dependencies: task._id },
    { $pull: { dependencies: task._id } },
  );
  await recomputeProjectProgress(task.projectId);
  emitToProject(String(task.projectId), SocketEvents.TASK_DELETED, { taskId: task.id });
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.DELETE,
    resourceType: 'Task',
    resourceId: task._id,
    summary: `Deleted task "${task.title}"`,
  });
}

// ---- helpers ----

async function findTaskInScope(scope: ReadScope, id: string): Promise<TaskDoc> {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest('Invalid task id');
  const task = await TaskModel.findOne({ _id: id, ...scope.tenantFilter });
  if (!task) throw AppError.notFound('Task not found');
  await assertProjectAccess(scope.user, task.projectId);
  return task;
}

function conflictOrNotFound(existing: TaskDoc, sentVersion: number): AppError {
  // We already confirmed the task exists in scope, so a null update means the
  // version guard failed — a concurrent writer moved ahead of this client.
  return AppError.conflict('This task was changed by someone else. Please refresh.', {
    yourVersion: sentVersion,
    currentVersion: existing.version,
  });
}

async function afterTaskMutation(
  scope: RequestScope,
  task: TaskDoc,
  event: (typeof SocketEvents)[keyof typeof SocketEvents],
  action: AuditAction,
  summary: string,
): Promise<void> {
  await recomputeProjectProgress(task.projectId);
  emitToProject(String(task.projectId), event, task.toJSON());
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action,
    resourceType: 'Task',
    resourceId: task._id,
    summary,
  });
}
