import { create } from 'zustand';
import type { AuthUser } from '@rockfort/shared';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  initialized: boolean;
  setAuth: (user: AuthUser, accessToken: string) => void;
  setToken: (accessToken: string) => void;
  clear: () => void;
  setInitialized: () => void;
}

/**
 * Auth lives in memory only: the access token is short-lived and the refresh
 * token is an httpOnly cookie the browser sends automatically. On reload we call
 * /auth/refresh to restore the session (see AuthProvider).
 */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  initialized: false,
  setAuth: (user, accessToken) => set({ user, accessToken }),
  setToken: (accessToken) => set({ accessToken }),
  clear: () => set({ user: null, accessToken: null }),
  setInitialized: () => set({ initialized: true }),
}));
