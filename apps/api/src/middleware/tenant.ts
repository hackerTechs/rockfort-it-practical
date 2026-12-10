import type { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import { isCrossOrgRole } from '@rockfort/shared';
import { AppError } from '../common/errors/AppError';

/**
 * Resolve the tenant scope for the request.
 *
 * - A normal user is hard-locked to their own organization. Any attempt to pass
 *   a different ?organizationId is rejected — this is a core isolation guarantee.
 * - A SUPER_ADMIN is cross-org: tenantId defaults to null (all orgs) but may be
 *   narrowed with ?organizationId to inspect one org.
 */
export function resolveTenant(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw AppError.unauthorized();

  const requested = (req.query.organizationId as string | undefined) ?? undefined;

  if (isCrossOrgRole(req.user.role)) {
    if (requested && !Types.ObjectId.isValid(requested)) {
      throw AppError.badRequest('Invalid organizationId');
    }
    req.tenantId = requested ?? null;
    next();
    return;
  }

  // Non-super-admin: ignore/forbid cross-org requests.
  if (requested && requested !== req.user.organizationId) {
    throw AppError.forbidden('Cross-organization access is not permitted');
  }
  req.tenantId = req.user.organizationId;
  next();
}

/**
 * Build the organizationId filter fragment for a tenant-scoped query. Returns an
 * empty object only for a cross-org super admin querying all orgs.
 */
export function tenantFilter(req: Request): Record<string, unknown> {
  if (req.tenantId === null || req.tenantId === undefined) return {};
  return { organizationId: new Types.ObjectId(req.tenantId) };
}

/**
 * The organizationId that newly created records must carry. A super admin must
 * target a specific org (via ?organizationId) to create tenant data.
 */
export function requireOrgContext(req: Request): Types.ObjectId {
  if (!req.tenantId) {
    throw AppError.badRequest(
      'An organization context is required. Super admins must pass ?organizationId.',
    );
  }
  return new Types.ObjectId(req.tenantId);
}
