import { Types } from 'mongoose';
import { Role } from '@rockfort/shared';
import type { RequestUser } from './types/express';
import { ProjectModel } from '../modules/projects/project.model';
import { ContractorModel } from '../modules/contractors/contractor.model';
import { AppError } from './errors/AppError';

/**
 * Record-level authorization. RBAC answers "may this role do X at all"; these
 * policies answer "may this specific user touch this specific project", which the
 * permission matrix cannot express.
 *
 * Reach rules:
 *   SUPER_ADMIN / ORG_ADMIN / PROJECT_MANAGER → any project in scope (org-wide)
 *   SITE_ENGINEER → projects where they are the manager or on the team
 *   CONTRACTOR    → projects their linked contractor profile is assigned to
 */
export async function userProjectScope(user: RequestUser): Promise<'ALL' | Types.ObjectId[]> {
  switch (user.role) {
    case Role.SUPER_ADMIN:
    case Role.ORG_ADMIN:
    case Role.PROJECT_MANAGER:
      return 'ALL';

    case Role.SITE_ENGINEER: {
      const uid = new Types.ObjectId(user.id);
      const projects = await ProjectModel.find({
        organizationId: user.organizationId,
        $or: [{ managerId: uid }, { team: uid }],
      })
        .select('_id')
        .lean();
      return projects.map((p) => p._id);
    }

    case Role.CONTRACTOR: {
      const contractor = await ContractorModel.findOne({
        organizationId: user.organizationId,
        userId: new Types.ObjectId(user.id),
      })
        .select('assignedProjects')
        .lean();
      return contractor?.assignedProjects ?? [];
    }

    default:
      return [];
  }
}

/** Mongo filter fragment restricting a `projectId` field to the user's scope. */
export async function projectScopeFilter(
  user: RequestUser,
  field = 'projectId',
): Promise<Record<string, unknown>> {
  const scope = await userProjectScope(user);
  if (scope === 'ALL') return {};
  return { [field]: { $in: scope } };
}

/** Throw unless the user may access the given project. */
export async function assertProjectAccess(
  user: RequestUser,
  projectId: string | Types.ObjectId,
): Promise<void> {
  const scope = await userProjectScope(user);
  if (scope === 'ALL') return;
  const allowed = scope.some((id) => id.equals(projectId));
  if (!allowed) throw AppError.forbidden('You do not have access to this project');
}
