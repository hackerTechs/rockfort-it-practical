import type { CookieOptions, Request, Response } from 'express';
import { AuditAction } from '@rockfort/shared';
import * as authService from './auth.service';
import { ok, created } from '../../common/http';
import { AppError } from '../../common/errors/AppError';
import { isProd } from '../../config/env';
import { recordActivity } from '../activity/activity.service';

const REFRESH_COOKIE = 'refresh_token';

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: 'lax',
  path: '/api/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, cookieOptions);
}

export async function registerOrg(req: Request, res: Response): Promise<void> {
  const { user, accessToken, refreshToken } = await authService.registerOrganization(req.body);
  setRefreshCookie(res, refreshToken);
  created(res, { user, accessToken });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body;
  const { user, accessToken, refreshToken } = await authService.login(email, password);
  setRefreshCookie(res, refreshToken);
  if (user.organizationId) {
    await recordActivity({
      organizationId: user.organizationId,
      actorId: user.id,
      actorName: user.name,
      action: AuditAction.LOGIN,
      resourceType: 'User',
      resourceId: user.id,
      summary: `${user.name} signed in`,
    });
  }
  ok(res, { user, accessToken });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw AppError.unauthorized('Missing refresh token');
  const { user, accessToken, refreshToken } = await authService.refresh(token);
  setRefreshCookie(res, refreshToken);
  ok(res, { user, accessToken });
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (req.user) await authService.logout(req.user.id);
  res.clearCookie(REFRESH_COOKIE, { ...cookieOptions, maxAge: undefined });
  ok(res, { success: true });
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await authService.getMe(req.user!.id);
  ok(res, { user });
}
