import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../common/errors/AppError';
import { verifyAccessToken } from '../common/utils/tokens';

/**
 * Authenticate via the `Authorization: Bearer <accessToken>` header. Populates
 * `req.user`. Does not touch the database — the access token is self-contained
 * and short-lived; revocation happens on the refresh path.
 */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw AppError.unauthorized('Missing bearer token');
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      organizationId: payload.org,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    };
    next();
  } catch {
    throw AppError.unauthorized('Invalid or expired token');
  }
}
