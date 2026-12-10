import { Types } from 'mongoose';
import { Role, type AuthUser } from '@rockfort/shared';
import { OrganizationModel } from '../organizations/organization.model';
import { UserModel, type UserDoc } from '../users/user.model';
import { AppError } from '../../common/errors/AppError';
import { hashPassword, verifyPassword } from '../../common/utils/password';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../common/utils/tokens';

function toAuthUser(user: UserDoc): AuthUser {
  return {
    id: user.id,
    organizationId: user.organizationId ? String(user.organizationId) : null,
    email: user.email,
    name: user.name,
    role: user.role as Role,
  };
}

function issueTokens(user: UserDoc): { accessToken: string; refreshToken: string } {
  const accessToken = signAccessToken({
    sub: user.id,
    org: user.organizationId ? String(user.organizationId) : null,
    role: user.role as Role,
    email: user.email,
    name: user.name,
  });
  const refreshToken = signRefreshToken({ sub: user.id, tv: user.tokenVersion });
  return { accessToken, refreshToken };
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
}

/**
 * Register a new organization and its first Org Admin in one step. Used for
 * tenant self-onboarding; the created admin can then invite the rest of the team.
 */
export async function registerOrganization(input: {
  organizationName: string;
  name: string;
  email: string;
  password: string;
}) {
  let slug = slugify(input.organizationName);
  if (!slug) slug = `org-${Date.now()}`;
  // Ensure slug uniqueness.
  if (await OrganizationModel.exists({ slug })) slug = `${slug}-${Date.now().toString(36)}`;

  const org = await OrganizationModel.create({ name: input.organizationName, slug });

  try {
    const passwordHash = await hashPassword(input.password);
    const user = await UserModel.create({
      organizationId: org._id,
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash,
      role: Role.ORG_ADMIN,
    });
    const tokens = issueTokens(user);
    return { user: toAuthUser(user), ...tokens };
  } catch (err) {
    // Roll back the org if admin creation fails (e.g. duplicate email).
    await OrganizationModel.deleteOne({ _id: org._id });
    throw err;
  }
}

export async function login(email: string, password: string) {
  const user = await UserModel.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user || !user.isActive) throw AppError.unauthorized('Invalid credentials');

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) throw AppError.unauthorized('Invalid credentials');

  const tokens = issueTokens(user);
  return { user: toAuthUser(user), ...tokens };
}

/** Rotate tokens from a valid, non-revoked refresh token. */
export async function refresh(refreshToken: string) {
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw AppError.unauthorized('Invalid refresh token');
  }

  if (!Types.ObjectId.isValid(payload.sub)) throw AppError.unauthorized();
  const user = await UserModel.findById(payload.sub);
  if (!user || !user.isActive) throw AppError.unauthorized();
  // tokenVersion mismatch ⇒ this refresh token was revoked (logout / pw change).
  if (user.tokenVersion !== payload.tv) throw AppError.unauthorized('Session expired');

  const tokens = issueTokens(user);
  return { user: toAuthUser(user), ...tokens };
}

/** Revoke all outstanding refresh tokens by bumping the user's token version. */
export async function logout(userId: string): Promise<void> {
  await UserModel.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

export async function getMe(userId: string): Promise<AuthUser> {
  const user = await UserModel.findById(userId);
  if (!user) throw AppError.notFound('User not found');
  return toAuthUser(user);
}
