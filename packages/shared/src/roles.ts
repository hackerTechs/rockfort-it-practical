/**
 * Roles & the permission matrix — the single source of truth for authorization.
 *
 * Permissions are coarse "capability" strings checked by the API's `authorize()`
 * middleware. Record-level access (e.g. a contractor only seeing their own
 * projects) is enforced separately by policy functions in the API, because a
 * capability alone cannot express "only rows assigned to me".
 */

export enum Role {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ORG_ADMIN = 'ORG_ADMIN',
  PROJECT_MANAGER = 'PROJECT_MANAGER',
  SITE_ENGINEER = 'SITE_ENGINEER',
  CONTRACTOR = 'CONTRACTOR',
}

export const ROLES = Object.values(Role);

/** Every capability a route can require. Keep as a flat union of strings. */
export type Permission =
  // Platform / org administration
  | 'org:manage'
  | 'org:read'
  | 'user:manage'
  | 'user:read'
  // Projects
  | 'project:create'
  | 'project:read'
  | 'project:update'
  | 'project:delete'
  // Tasks
  | 'task:create'
  | 'task:read'
  | 'task:update'
  | 'task:delete'
  | 'task:comment'
  // Contractors
  | 'contractor:manage'
  | 'contractor:read'
  | 'contractor:submit-progress'
  | 'invoice:create'
  | 'invoice:approve'
  // Materials / inventory
  | 'material:manage'
  | 'material:read'
  | 'material:request'
  | 'material:approve'
  // Approvals
  | 'approval:read'
  | 'milestone:approve'
  // Documents
  | 'document:upload'
  | 'document:read'
  | 'document:delete'
  // Expenses / budget
  | 'expense:manage'
  | 'budget:read'
  // Dashboard / activity
  | 'dashboard:read'
  | 'activity:read';

const ALL: Permission[] = [
  'org:manage', 'org:read', 'user:manage', 'user:read',
  'project:create', 'project:read', 'project:update', 'project:delete',
  'task:create', 'task:read', 'task:update', 'task:delete', 'task:comment',
  'contractor:manage', 'contractor:read', 'contractor:submit-progress',
  'invoice:create', 'invoice:approve',
  'material:manage', 'material:read', 'material:request', 'material:approve',
  'approval:read', 'milestone:approve',
  'document:upload', 'document:read', 'document:delete',
  'expense:manage', 'budget:read',
  'dashboard:read', 'activity:read',
];

/**
 * Role → granted permissions. A Super Admin gets everything (and is additionally
 * the only cross-organization role). Lower roles are intentionally narrow; the
 * record-level policies tighten them further.
 */
export const PERMISSION_MATRIX: Record<Role, Permission[]> = {
  [Role.SUPER_ADMIN]: [...ALL],

  [Role.ORG_ADMIN]: [
    'org:read', 'user:manage', 'user:read',
    'project:create', 'project:read', 'project:update', 'project:delete',
    'task:create', 'task:read', 'task:update', 'task:delete', 'task:comment',
    'contractor:manage', 'contractor:read', 'invoice:approve',
    'material:manage', 'material:read', 'material:approve',
    'approval:read', 'milestone:approve',
    'document:upload', 'document:read', 'document:delete',
    'expense:manage', 'budget:read',
    'dashboard:read', 'activity:read',
  ],

  [Role.PROJECT_MANAGER]: [
    'user:read',
    'project:create', 'project:read', 'project:update',
    'task:create', 'task:read', 'task:update', 'task:delete', 'task:comment',
    'contractor:manage', 'contractor:read', 'invoice:approve',
    'material:manage', 'material:read', 'material:approve',
    'approval:read', 'milestone:approve',
    'document:upload', 'document:read', 'document:delete',
    'expense:manage', 'budget:read',
    'dashboard:read', 'activity:read',
  ],

  [Role.SITE_ENGINEER]: [
    'user:read',
    'project:read',
    'task:create', 'task:read', 'task:update', 'task:comment',
    'contractor:read',
    'material:read', 'material:request',
    'approval:read',
    'document:upload', 'document:read',
    'budget:read',
    'dashboard:read', 'activity:read',
  ],

  [Role.CONTRACTOR]: [
    'project:read',
    'task:read', 'task:update', 'task:comment',
    'contractor:submit-progress', 'invoice:create',
    'material:read',
    'document:upload', 'document:read',
    'dashboard:read',
  ],
};

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return PERMISSION_MATRIX[role]?.includes(permission) ?? false;
}

/** Roles with cross-organization reach. Only the platform owner. */
export function isCrossOrgRole(role: Role): boolean {
  return role === Role.SUPER_ADMIN;
}
