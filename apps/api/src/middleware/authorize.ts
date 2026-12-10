import type { NextFunction, Request, Response } from 'express';
import { type Permission, type Role, roleHasPermission } from '@rockfort/shared';
import { AppError } from '../common/errors/AppError';

/**
 * Require that the authenticated user's role grants EVERY listed permission.
 * This is the coarse, API-level gate. Record-level ownership (e.g. a contractor
 * only seeing their own projects) is enforced separately in services/policies.
 */
export function authorize(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) throw AppError.unauthorized();
    const ok = permissions.every((p) => roleHasPermission(req.user!.role, p));
    if (!ok) {
      throw AppError.forbidden(
        `Role ${req.user.role} lacks required permission(s): ${permissions.join(', ')}`,
      );
    }
    next();
  };
}

/** Restrict a route to specific roles regardless of the permission matrix. */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) throw AppError.unauthorized();
    if (!roles.includes(req.user.role)) {
      throw AppError.forbidden(`This action is restricted to: ${roles.join(', ')}`);
    }
    next();
  };
}
