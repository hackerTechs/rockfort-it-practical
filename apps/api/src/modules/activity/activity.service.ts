import { Types } from 'mongoose';
import { SocketEvents } from '@rockfort/shared';
import { ActivityLogModel } from './activity.model';
import { emitToOrg } from '../../realtime/emit';
import { logger } from '../../config/logger';

export interface RecordActivityInput {
  organizationId: Types.ObjectId | string;
  actorId: Types.ObjectId | string;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId: Types.ObjectId | string;
  summary?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Append an audit entry and broadcast it to the org's activity feed. Audit
 * writes must never break the primary operation, so failures are logged, not
 * thrown.
 */
export async function recordActivity(input: RecordActivityInput): Promise<void> {
  try {
    const log = await ActivityLogModel.create({
      organizationId: input.organizationId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      summary: input.summary ?? '',
      metadata: input.metadata ?? {},
    });
    emitToOrg(String(input.organizationId), SocketEvents.ACTIVITY, log.toJSON());
  } catch (err) {
    logger.warn({ err }, 'failed to record activity');
  }
}
