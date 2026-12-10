import { Types } from 'mongoose';
import { NotificationType, SocketEvents } from '@rockfort/shared';
import { NotificationModel } from './notification.model';
import { emitToUser } from '../../realtime/emit';
import { logger } from '../../config/logger';
import { serializeList } from '../../common/utils/serialize';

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

export async function listForUser(
  userId: string,
  opts: { page: number; limit: number; unreadOnly?: boolean },
) {
  const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
  if (opts.unreadOnly) filter.read = false;
  const limit = Math.min(100, opts.limit || 20);
  const [data, total, unread] = await Promise.all([
    NotificationModel.find(filter)
      .sort({ createdAt: -1 })
      .skip((opts.page - 1) * limit)
      .limit(limit)
      .lean(),
    NotificationModel.countDocuments(filter),
    NotificationModel.countDocuments({ userId: new Types.ObjectId(userId), read: false }),
  ]);
  return {
    data: serializeList(data as unknown as Record<string, unknown>[]),
    page: opts.page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    unread,
  };
}

export async function markRead(userId: string, id: string): Promise<void> {
  await NotificationModel.updateOne(
    { _id: id, userId: new Types.ObjectId(userId) },
    { $set: { read: true } },
  );
}

export async function markAllRead(userId: string): Promise<void> {
  await NotificationModel.updateMany(
    { userId: new Types.ObjectId(userId), read: false },
    { $set: { read: true } },
  );
}
