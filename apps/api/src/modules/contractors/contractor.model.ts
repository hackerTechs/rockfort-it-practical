import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { ContractorStatus } from '@rockfort/shared';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

const contractorSchema = new Schema({
  ...tenantFields,
  name: { type: String, required: true, trim: true },
  company: { type: String, default: '' },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, default: '' },
  specialisation: { type: String, default: '' },
  status: { type: String, enum: Object.values(ContractorStatus), default: ContractorStatus.ACTIVE },
  agreedCost: { type: Number, default: 0, min: 0 },
  assignedProjects: { type: [{ type: Schema.Types.ObjectId, ref: 'Project' }], default: [] },
  // Optional link to a login account with role CONTRACTOR — drives record-level
  // access so a contractor only sees their own assignments.
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
});
contractorSchema.plugin(basePlugin);

contractorSchema.index({ organizationId: 1, email: 1 }, { unique: true });
contractorSchema.index({ organizationId: 1, name: 'text', company: 'text', specialisation: 'text' });

export type Contractor = InferSchemaType<typeof contractorSchema>;
export type ContractorDoc = HydratedDocument<Contractor>;
export const ContractorModel = model('Contractor', contractorSchema);
