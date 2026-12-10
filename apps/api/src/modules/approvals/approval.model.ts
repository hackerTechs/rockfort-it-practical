import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { ApprovalStatus, ApprovalType } from '@rockfort/shared';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

const historyEntrySchema = new Schema(
  {
    reviewerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reviewerName: { type: String, required: true },
    action: { type: String, enum: ['APPROVE', 'REJECT', 'REQUEST'], required: true },
    comment: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const approvalSchema = new Schema({
  ...tenantFields,
  type: { type: String, enum: Object.values(ApprovalType), required: true },
  // Polymorphic pointer to the underlying resource (material request / invoice / milestone).
  resourceId: { type: Schema.Types.ObjectId, required: true, index: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
  status: { type: String, enum: Object.values(ApprovalStatus), default: ApprovalStatus.PENDING },
  requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  // Append-only trail — never edited in place.
  history: { type: [historyEntrySchema], default: [] },
});
approvalSchema.plugin(basePlugin);

approvalSchema.index({ organizationId: 1, status: 1, type: 1, createdAt: -1 });
approvalSchema.index({ organizationId: 1, resourceId: 1 });

export type Approval = InferSchemaType<typeof approvalSchema>;
export type ApprovalDoc = HydratedDocument<Approval>;
export const ApprovalModel = model('Approval', approvalSchema);
