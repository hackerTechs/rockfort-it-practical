import { AuditAction, Role, type AuthUser } from '@rockfort/shared';
import { UserModel } from './user.model';
import { AppError } from '../../common/errors/AppError';
import type { RequestScope } from '../../common/scope';
import { paginate } from '../../common/utils/queryBuilder';
import { hashPassword } from '../../common/utils/password';
import { recordActivity } from '../activity/activity.service';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;

const PUBLIC_FIELDS = '-passwordHash -tokenVersion';

export async function listUsers(
  scope: ReadScope,
  opts: { page: number; limit: number; search?: string; sort?: string; role?: string },
) {
  const filter: Record<string, unknown> = { ...scope.tenantFilter };
  if (opts.role) filter.role = opts.role;
  const result = await paginate(UserModel, {
    page: opts.page,
    limit: opts.limit,
    search: opts.search,
    sort: opts.sort,
    searchFields: ['name', 'email'],
    filter,
  });
  // Strip sensitive fields from lean docs.
  result.data = result.data.map((u) => {
    const { passwordHash, tokenVersion, ...rest } = u as Record<string, unknown>;
    void passwordHash;
    void tokenVersion;
    return rest;
  }) as typeof result.data;
  return result;
}

export async function createUser(
  scope: RequestScope,
  input: { name: string; email: string; password: string; role: Role },
): Promise<AuthUser> {
  // An org admin cannot mint a super admin.
  if (input.role === Role.SUPER_ADMIN) {
    throw AppError.forbidden('Cannot create a super admin');
  }
  const passwordHash = await hashPassword(input.password);
  const user = await UserModel.create({
    organizationId: scope.orgId,
    name: input.name,
    email: input.email.toLowerCase(),
    passwordHash,
    role: input.role,
  });
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.CREATE,
    resourceType: 'User',
    resourceId: user._id,
    summary: `Invited ${user.name} as ${user.role}`,
  });
  return {
    id: user.id,
    organizationId: String(user.organizationId),
    email: user.email,
    name: user.name,
    role: user.role as Role,
  };
}

export async function deactivateUser(scope: RequestScope, id: string) {
  if (id === scope.user.id) throw AppError.badRequest('You cannot deactivate yourself');
  const user = await UserModel.findOneAndUpdate(
    { _id: id, ...scope.tenantFilter },
    { $set: { isActive: false }, $inc: { tokenVersion: 1 } },
    { new: true },
  ).select(PUBLIC_FIELDS);
  if (!user) throw AppError.notFound('User not found');
  return user.toJSON();
}
