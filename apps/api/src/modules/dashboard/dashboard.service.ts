import { Types } from 'mongoose';
import {
  ContractorStatus,
  MaterialRequestStatus,
  MilestoneStatus,
  ProjectStatus,
  TaskStatus,
  type DashboardSummary,
} from '@rockfort/shared';
import { ProjectModel } from '../projects/project.model';
import { TaskModel } from '../tasks/task.model';
import { ContractorModel } from '../contractors/contractor.model';
import { MaterialRequestModel } from '../materials/materialRequest.model';
import type { RequestScope } from '../../common/scope';
import { userProjectScope } from '../../common/policy';
import { cache } from '../../config/redis';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;

/**
 * Build the dashboard summary with Mongo aggregation pipelines, scoped to the
 * projects the caller may see. Cached briefly in Redis (keyed by org + the
 * caller's project scope) to absorb repeated loads cheaply; a cache miss simply
 * recomputes.
 */
export async function getDashboard(scope: ReadScope): Promise<DashboardSummary> {
  const orgFilter = scope.tenantFilter;
  const scopeResult = await userProjectScope(scope.user);

  const projectMatch: Record<string, unknown> = { ...orgFilter };
  let projectIds: Types.ObjectId[] | null = null;
  if (scopeResult !== 'ALL') {
    projectIds = scopeResult;
    projectMatch._id = { $in: projectIds };
  }

  const cacheKey = `dashboard:${scope.user.organizationId ?? 'all'}:${
    projectIds ? projectIds.map(String).sort().join(',') : 'ALL'
  }`;
  const cached = await cache.get<DashboardSummary>(cacheKey);
  if (cached) return cached;

  const taskProjectFilter = projectIds ? { projectId: { $in: projectIds } } : {};
  const now = new Date();

  const [
    projects,
    tasksByStatusAgg,
    pendingTasks,
    contractors,
    pendingRequests,
    delayedMilestonesAgg,
  ] = await Promise.all([
    ProjectModel.find(projectMatch)
      .select('name status estimatedBudget actualExpense progress')
      .lean(),
    TaskModel.aggregate([
      { $match: { ...orgFilter, ...taskProjectFilter } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    TaskModel.countDocuments({ ...orgFilter, ...taskProjectFilter, status: { $ne: TaskStatus.DONE } }),
    ContractorModel.countDocuments({ ...orgFilter, status: ContractorStatus.ACTIVE }),
    MaterialRequestModel.countDocuments({ ...orgFilter, status: MaterialRequestStatus.PENDING }),
    ProjectModel.aggregate([
      { $match: projectMatch },
      { $unwind: '$phases' },
      { $unwind: '$phases.milestones' },
      {
        $match: {
          'phases.milestones.status': { $ne: MilestoneStatus.COMPLETED },
          'phases.milestones.dueDate': { $lt: now },
        },
      },
      { $count: 'count' },
    ]),
  ]);

  const estimatedBudget = projects.reduce((s, p) => s + (p.estimatedBudget ?? 0), 0);
  const actualExpense = projects.reduce((s, p) => s + (p.actualExpense ?? 0), 0);
  const overallProgress =
    projects.length === 0
      ? 0
      : Math.round(projects.reduce((s, p) => s + (p.progress ?? 0), 0) / projects.length);

  const summary: DashboardSummary = {
    totalProjects: projects.length,
    activeSites: projects.filter((p) => p.status === ProjectStatus.ACTIVE).length,
    contractors,
    pendingTasks,
    delayedMilestones: delayedMilestonesAgg[0]?.count ?? 0,
    materialRequests: pendingRequests,
    estimatedBudget,
    actualExpense,
    overallProgress,
    budgetByProject: projects.map((p) => ({
      projectId: String(p._id),
      name: p.name,
      estimated: p.estimatedBudget ?? 0,
      actual: p.actualExpense ?? 0,
    })),
    tasksByStatus: Object.values(TaskStatus).map((status) => ({
      status,
      count: tasksByStatusAgg.find((t) => t._id === status)?.count ?? 0,
    })),
    projectsOverBudget: projects
      .filter((p) => (p.actualExpense ?? 0) > (p.estimatedBudget ?? 0))
      .map((p) => ({
        projectId: String(p._id),
        name: p.name,
        estimated: p.estimatedBudget ?? 0,
        actual: p.actualExpense ?? 0,
      })),
  };

  await cache.set(cacheKey, summary, 15);
  return summary;
}
