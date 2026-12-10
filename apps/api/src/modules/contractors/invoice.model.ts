import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { InvoiceStatus } from '@rockfort/shared';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

const invoiceSchema = new Schema({
  ...tenantFields,
  contractorId: { type: Schema.Types.ObjectId, ref: 'Contractor', required: true, index: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  amount: { type: Number, required: true, min: 0 },
  description: { type: String, default: '' },
  status: { type: String, enum: Object.values(InvoiceStatus), default: InvoiceStatus.SUBMITTED },
});
invoiceSchema.plugin(basePlugin);

invoiceSchema.index({ organizationId: 1, status: 1, createdAt: -1 });

export type Invoice = InferSchemaType<typeof invoiceSchema>;
export type InvoiceDoc = HydratedDocument<Invoice>;
export const InvoiceModel = model('Invoice', invoiceSchema);
