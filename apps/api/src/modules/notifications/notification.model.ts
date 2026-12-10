import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { NotificationType } from '@rockfort/shared';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

const notificationSchema = new Schema({
  ...tenantFields,
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: Object.values(NotificationType), required: true },
  title: { type: String, required: true },
  message: { type: String, default: '' },
  link: { type: String, default: '' },
  read: { type: Boolean, default: false },
});
notificationSchema.plugin(basePlugin);

notificationSchema.index({ organizationId: 1, userId: 1, read: 1, createdAt: -1 });

export type Notification = InferSchemaType<typeof notificationSchema>;
export type NotificationDoc = HydratedDocument<Notification>;
export const NotificationModel = model('Notification', notificationSchema);
