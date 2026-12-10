import { io, type Socket } from 'socket.io-client';
import { SocketEvents } from '@rockfort/shared';
import { useAuthStore } from '@/stores/auth';

let socket: Socket | null = null;

/**
 * Lazily create the shared Socket.IO connection, authenticated with the current
 * access token. Reconnection + state recovery are handled by Socket.IO; on
 * reconnect, callers invalidate affected queries to resync any missed events.
 */
export function getSocket(): Socket {
  if (socket) return socket;
  socket = io({
    path: '/socket.io',
    autoConnect: false,
    auth: (cb) => cb({ token: useAuthStore.getState().accessToken }),
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
  });
  return socket;
}

export function connectSocket(): void {
  const s = getSocket();
  if (!s.connected) s.connect();
}

export function disconnectSocket(): void {
  socket?.disconnect();
}

export function joinProjectRoom(projectId: string): void {
  getSocket().emit(SocketEvents.JOIN_PROJECT, projectId);
}

export function leaveProjectRoom(projectId: string): void {
  getSocket().emit(SocketEvents.LEAVE_PROJECT, projectId);
}
