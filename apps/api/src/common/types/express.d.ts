import type { Role } from '@rockfort/shared';

/** The authenticated principal attached to every protected request. */
export interface RequestUser {
  id: string;
  organizationId: string | null; // null only for SUPER_ADMIN
  email: string;
  name: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: RequestUser;
      /**
       * Tenant scope resolved by the tenant middleware. For a normal user this is
       * their own organizationId; for a SUPER_ADMIN it is null (cross-org) unless
       * they pass an explicit ?organizationId override.
       */
      tenantId?: string | null;
    }
  }
}

export {};
