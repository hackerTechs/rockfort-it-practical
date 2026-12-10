import { Types } from 'mongoose';
import { AuditAction, ExpenseType, type ExpenseDTO } from '@rockfort/shared';
import { ExpenseModel } from './expense.model';
import { ProjectModel } from '../projects/project.model';
import type { RequestScope } from '../../common/scope';
import { paginate, type ListOptions } from '../../common/utils/queryBuilder';
import { assertProjectAccess, projectScopeFilter } from '../../common/policy';
import { recordActivity } from '../activity/activity.service';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;

/**
 * Record an expense against a project and keep the project's denormalised
 * `actualExpense` running total in step (atomic `$inc`). Shared entry point used
 * directly and by the invoice/material approval flows.
 */
export async function addExpense(params: {
  orgId: Types.ObjectId | string;
  projectId: Types.ObjectId | string;
  type: ExpenseType;
  amount: number;
  description?: string;
  incurredAt?: Date;
  sourceRef?: Types.ObjectId | string | null;
}): Promise<ExpenseDTO> {
  const expense = await ExpenseModel.create({
    organizationId: params.orgId,
    projectId: params.projectId,
    type: params.type,
    amount: params.amount,
    description: params.description ?? '',
    incurredAt: params.incurredAt ?? new Date(),
    sourceRef: params.sourceRef ?? null,
  });
  await ProjectModel.updateOne(
    { _id: params.projectId, organizationId: params.orgId },
    { $inc: { actualExpense: params.amount } },
  );
  return expense.toJSON() as unknown as ExpenseDTO;
}

export async function createExpense(
  scope: RequestScope,
  input: { projectId: string; type: ExpenseType; amount: number; description?: string; incurredAt?: Date },
) {
  await assertProjectAccess(scope.user, input.projectId);
  const expense = await addExpense({ orgId: scope.orgId, ...input });
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.CREATE,
    resourceType: 'Expense',
    resourceId: new Types.ObjectId(expense.id),
    summary: `Logged ${input.type} expense of ${input.amount}`,
  });
  return expense;
}

export async function listExpenses(
  scope: ReadScope,
  opts: Omit<ListOptions, 'filter'>,
  projectId?: string,
) {
  const accessFilter = await projectScopeFilter(scope.user);
  const filter: Record<string, unknown> = { ...scope.tenantFilter, ...accessFilter };
  if (projectId && Types.ObjectId.isValid(projectId)) filter.projectId = projectId;
  return paginate(ExpenseModel, { ...opts, filter });
}
