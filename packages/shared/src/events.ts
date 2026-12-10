/**
 * Socket.IO event names — shared so the server and client never drift.
 * Client→server events use the `client:` prefix; server→client use `server:`.
 */
export const SocketEvents = {
  // room management (client → server)
  JOIN_PROJECT: 'client:join-project',
  LEAVE_PROJECT: 'client:leave-project',

  // tasks (server → client)
  TASK_CREATED: 'server:task-created',
  TASK_UPDATED: 'server:task-updated',
  TASK_MOVED: 'server:task-moved',
  TASK_DELETED: 'server:task-deleted',
  COMMENT_ADDED: 'server:comment-added',

  // project activity (server → client)
  ACTIVITY: 'server:activity',

  // materials / approvals (server → client)
  MATERIAL_UPDATED: 'server:material-updated',
  MATERIAL_REQUEST_UPDATED: 'server:material-request-updated',
  APPROVAL_UPDATED: 'server:approval-updated',

  // notifications (server → client, personal room)
  NOTIFICATION: 'server:notification',
} as const;

export type SocketEvent = (typeof SocketEvents)[keyof typeof SocketEvents];

export const roomForOrg = (orgId: string) => `org:${orgId}`;
export const roomForProject = (projectId: string) => `project:${projectId}`;
export const roomForUser = (userId: string) => `user:${userId}`;
