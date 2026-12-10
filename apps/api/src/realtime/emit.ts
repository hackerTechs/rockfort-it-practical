import {
  type SocketEvent,
  roomForOrg,
  roomForProject,
  roomForUser,
} from '@rockfort/shared';
import { getIoOrNull } from './socket';

/**
 * Emit helpers used by services. All are null-safe: when sockets are disabled
 * (e.g. during unit tests) they simply no-op, so business logic never depends on
 * a live socket server.
 */

export function emitToOrg(orgId: string, event: SocketEvent, payload: unknown): void {
  getIoOrNull()?.to(roomForOrg(orgId)).emit(event, payload);
}

export function emitToProject(projectId: string, event: SocketEvent, payload: unknown): void {
  getIoOrNull()?.to(roomForProject(projectId)).emit(event, payload);
}

export function emitToUser(userId: string, event: SocketEvent, payload: unknown): void {
  getIoOrNull()?.to(roomForUser(userId)).emit(event, payload);
}
