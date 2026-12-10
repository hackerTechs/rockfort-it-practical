import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

/**
 * Immutable audit trail: who did what to which resource, and when. Written by the
 * central audit service; never updated or deleted through the API.
 */
const activityLogSchema = new Schema({
  ...tenantFields,
  actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  actorName: { type: String, required: true },
  action: { type: String, required: true },
  resourceType: { type: String, required: true },
  resourceId: { type: Schema.Types.ObjectId, required: true },
  summary: { type: String, default: '' },
  metadata: { type: Schema.Types.Mixed, default: {} },
});
activityLogSchema.plugin(basePlugin);

activityLogSchema.index({ organizationId: 1, createdAt: -1 });
activityLogSchema.index({ organizationId: 1, resourceType: 1, resourceId: 1 });

export type ActivityLog = InferSchemaType<typeof activityLogSchema>;
export type ActivityLogDoc = HydratedDocument<ActivityLog>;
export const ActivityLogModel = model('ActivityLog', activityLogSchema);
