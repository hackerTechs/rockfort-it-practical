import { Types } from 'mongoose';
import { Role, TaskStatus } from '@rockfort/shared';
import { OrganizationModel } from '../../src/modules/organizations/organization.model';
import { UserModel } from '../../src/modules/users/user.model';
import { ProjectModel } from '../../src/modules/projects/project.model';
import { MaterialModel } from '../../src/modules/materials/material.model';
import { ContractorModel } from '../../src/modules/contractors/contractor.model';
import { hashPassword } from '../../src/common/utils/password';
import { signAccessToken } from '../../src/common/utils/tokens';

let counter = 0;
const uniq = () => `${Date.now()}-${counter++}`;

export async function makeOrg(name = `Org ${uniq()}`) {
  return OrganizationModel.create({ name, slug: `org-${uniq()}` });
}

export interface TestUser {
  id: string;
  token: string;
  role: Role;
  organizationId: string | null;
  name: string;
  email: string;
}

export async function makeUser(opts: {
  org?: { _id: Types.ObjectId } | null;
  role: Role;
  name?: string;
}): Promise<TestUser> {
  const name = opts.name ?? `${opts.role} ${uniq()}`;
  const email = `${opts.role.toLowerCase()}-${uniq()}@test.dev`;
  const passwordHash = await hashPassword('Password123!');
  const user = await UserModel.create({
    organizationId: opts.org?._id ?? null,
    name,
    email,
    passwordHash,
    role: opts.role,
  });
  const token = signAccessToken({
    sub: user.id,
    org: user.organizationId ? String(user.organizationId) : null,
    role: user.role as Role,
    email: user.email,
    name: user.name,
  });
  return {
    id: user.id,
    token,
    role: opts.role,
    organizationId: user.organizationId ? String(user.organizationId) : null,
    name,
    email,
  };
}

export async function makeProject(opts: {
  org: { _id: Types.ObjectId };
  manager: TestUser;
  team?: TestUser[];
  name?: string;
  estimatedBudget?: number;
}) {
  return ProjectModel.create({
    organizationId: opts.org._id,
    name: opts.name ?? `Project ${uniq()}`,
    description: 'Test project',
    location: 'Test City',
    estimatedBudget: opts.estimatedBudget ?? 1_000_000,
    startDate: new Date('2026-01-01'),
    expectedCompletionDate: new Date('2026-12-31'),
    managerId: new Types.ObjectId(opts.manager.id),
    team: (opts.team ?? []).map((u) => new Types.ObjectId(u.id)),
  });
}

export async function makeMaterial(opts: {
  org: { _id: Types.ObjectId };
  totalQuantity: number;
  name?: string;
}) {
  return MaterialModel.create({
    organizationId: opts.org._id,
    name: opts.name ?? `Material ${uniq()}`,
    sku: `SKU-${uniq()}`,
    unit: 'bags',
    unitCost: 100,
    totalQuantity: opts.totalQuantity,
    reservedQuantity: 0,
    consumedQuantity: 0,
    availableQuantity: opts.totalQuantity,
    reorderLevel: 0,
  });
}

export async function linkContractor(opts: {
  org: { _id: Types.ObjectId };
  user: TestUser;
  projects?: { _id: Types.ObjectId }[];
}) {
  return ContractorModel.create({
    organizationId: opts.org._id,
    name: opts.user.name,
    email: opts.user.email,
    userId: new Types.ObjectId(opts.user.id),
    assignedProjects: (opts.projects ?? []).map((p) => p._id),
  });
}

export const TASK_DONE = TaskStatus.DONE;
