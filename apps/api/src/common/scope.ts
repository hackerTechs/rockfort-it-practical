import { Types } from 'mongoose';
import type { Request } from 'express';
import type { RequestUser } from './types/express';
import { tenantFilter, requireOrgContext } from '../middleware/tenant';

/**
 * The per-request authorization context passed into services: the caller, the
 * tenant-scoped query filter, and the org id to stamp on new records.
 */
export interface RequestScope {
  user: RequestUser;
  tenantFilter: Record<string, unknown>;
  orgId: Types.ObjectId;
}

export function buildScope(req: Request): RequestScope {
  return {
    user: req.user!,
    tenantFilter: tenantFilter(req),
    orgId: requireOrgContext(req),
  };
}

/** Read-only scope for list/read endpoints where a super admin may span orgs. */
export function buildReadScope(req: Request): Omit<RequestScope, 'orgId'> & { orgId: Types.ObjectId | null } {
  return {
    user: req.user!,
    tenantFilter: tenantFilter(req),
    orgId: req.tenantId ? new Types.ObjectId(req.tenantId) : null,
  };
}
