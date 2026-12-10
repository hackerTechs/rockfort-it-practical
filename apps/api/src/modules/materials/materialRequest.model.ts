import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { MaterialRequestStatus } from '@rockfort/shared';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

const materialRequestSchema = new Schema({
  ...tenantFields,
  materialId: { type: Schema.Types.ObjectId, ref: 'Material', required: true, index: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  quantity: { type: Number, required: true, min: 1 },
  status: {
    type: String,
    enum: Object.values(MaterialRequestStatus),
    default: MaterialRequestStatus.PENDING,
  },
  // Whether this request currently holds a reservation against the material.
  // Used to release stock correctly on reject/cancel without double-release.
  reservationHeld: { type: Boolean, default: true },
});
materialRequestSchema.plugin(basePlugin);

materialRequestSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
materialRequestSchema.index({ organizationId: 1, materialId: 1 });

export type MaterialRequest = InferSchemaType<typeof materialRequestSchema>;
export type MaterialRequestDoc = HydratedDocument<MaterialRequest>;
export const MaterialRequestModel = model('MaterialRequest', materialRequestSchema);
