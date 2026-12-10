import { Types } from 'mongoose';
import { NotificationType, SocketEvents } from '@rockfort/shared';
import { NotificationModel } from './notification.model';
import { emitToUser } from '../../realtime/emit';
import { logger } from '../../config/logger';

export interface NotifyInput {
  organizationId: Types.ObjectId | string;
  userId: Types.ObjectId | string;
  type: NotificationType;
  title: string;
  message?: string;
  link?: string;
}

/** Persist a notification and push it to the recipient in real time. */
export async function notify(input: NotifyInput): Promise<void> {
  try {
    const n = await NotificationModel.create({
      organizationId: input.organizationId,
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message ?? '',
      link: input.link ?? '',
    });
    emitToUser(String(input.userId), SocketEvents.NOTIFICATION, n.toJSON());
  } catch (err) {
    logger.warn({ err }, 'failed to create notification');
  }
}

/** Fan a notification out to several recipients (e.g. all project managers). */
export async function notifyMany(
  recipients: Array<Types.ObjectId | string>,
  base: Omit<NotifyInput, 'userId'>,
): Promise<void> {
  const unique = [...new Set(recipients.map(String))];
  await Promise.all(unique.map((userId) => notify({ ...base, userId })));
}
