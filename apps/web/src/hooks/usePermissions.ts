import { type Permission, roleHasPermission } from '@rockfort/shared';
import { useAuthStore } from '@/stores/auth';

/** Returns a predicate for checking the current user's permissions in the UI. */
export function useCan(): (permission: Permission) => boolean {
  const role = useAuthStore((s) => s.user?.role);
  return (permission: Permission) => (role ? roleHasPermission(role, permission) : false);
}
