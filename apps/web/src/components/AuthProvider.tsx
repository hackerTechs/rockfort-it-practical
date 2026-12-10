import { useEffect, type ReactNode } from 'react';
import axios from 'axios';
import { useAuthStore } from '@/stores/auth';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import { Spinner } from '@/components/ui/misc';

/**
 * On mount, restore the session from the httpOnly refresh cookie. Once a token is
 * present, open the socket connection; tear it down on sign-out.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const { initialized, setAuth, setInitialized, clear, accessToken } = useAuthStore();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await axios.post('/api/auth/refresh', {}, { withCredentials: true });
        if (active) setAuth(res.data.user, res.data.accessToken);
      } catch {
        if (active) clear();
      } finally {
        if (active) setInitialized();
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (accessToken) connectSocket();
    else disconnectSocket();
  }, [accessToken]);

  if (!initialized) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }
  return <>{children}</>;
}
