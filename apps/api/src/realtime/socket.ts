import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { SocketEvents, roomForOrg, roomForUser, isCrossOrgRole } from '@rockfort/shared';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { verifyAccessToken, type AccessTokenPayload } from '../common/utils/tokens';

let io: Server | null = null;

interface SocketData {
  user: AccessTokenPayload;
}

export function initSocket(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: { origin: env.WEB_ORIGIN, credentials: true },
    // Lets a briefly-disconnected client resume its session and receive events it
    // missed, instead of silently dropping them.
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000 },
  });

  // Authenticate every socket on handshake using the same access token as HTTP.
  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      socket.handshake.headers.authorization?.replace('Bearer ', '');
    if (!token) return next(new Error('unauthorized'));
    try {
      const user = verifyAccessToken(token);
      (socket.data as SocketData).user = user;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket.data as SocketData).user;

    // Personal room (for notifications) + org room (for org-wide activity).
    socket.join(roomForUser(user.sub));
    if (user.org) socket.join(roomForOrg(user.org));

    logger.debug({ userId: user.sub, org: user.org }, 'socket connected');

    // A client joins a project room to receive that board's live updates. We
    // re-check org membership here so a user cannot subscribe to another org's
    // project room by guessing its id.
    socket.on(SocketEvents.JOIN_PROJECT, (projectId: string) => {
      if (typeof projectId !== 'string') return;
      void authorizeProjectRoom(user, projectId).then((allowed) => {
        if (allowed) socket.join(`project:${projectId}`);
      });
    });

    socket.on(SocketEvents.LEAVE_PROJECT, (projectId: string) => {
      if (typeof projectId === 'string') socket.leave(`project:${projectId}`);
    });

    socket.on('disconnect', () => logger.debug({ userId: user.sub }, 'socket disconnected'));
  });

  return io;
}

/** Guard: may this user subscribe to this project's live room? */
async function authorizeProjectRoom(user: AccessTokenPayload, projectId: string): Promise<boolean> {
  if (isCrossOrgRole(user.role)) return true;
  // Lazy import to avoid a cycle (model layer → socket layer).
  const { ProjectModel } = await import('../modules/projects/project.model');
  const project = await ProjectModel.findById(projectId).select('organizationId').lean();
  return Boolean(project && String(project.organizationId) === user.org);
}

export function getIo(): Server {
  if (!io) throw new Error('Socket.IO not initialised');
  return io;
}

/** Null-safe accessor for contexts where sockets may be disabled (tests). */
export function getIoOrNull(): Server | null {
  return io;
}
