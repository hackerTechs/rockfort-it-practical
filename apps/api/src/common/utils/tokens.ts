import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Role } from '@rockfort/shared';
import { env } from '../../config/env';

export interface AccessTokenPayload {
  sub: string; // user id
  org: string | null; // organization id
  role: Role;
  email: string;
  name: string;
}

export interface RefreshTokenPayload {
  sub: string;
  tv: number; // token version — bumped on logout / password change to revoke
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL,
  } as SignOptions);
}

export function signRefreshToken(payload: RefreshTokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_TTL,
  } as SignOptions);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
}
