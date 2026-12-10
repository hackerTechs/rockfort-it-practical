import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { ExpenseType } from '@rockfort/shared';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

const expenseSchema = new Schema({
  ...tenantFields,
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  type: { type: String, enum: Object.values(ExpenseType), required: true },
  amount: { type: Number, required: true, min: 0 },
  description: { type: String, default: '' },
  incurredAt: { type: Date, default: Date.now },
  // Back-reference when an expense was created from an approved invoice/material.
  sourceRef: { type: Schema.Types.ObjectId, default: null },
});
expenseSchema.plugin(basePlugin);

expenseSchema.index({ organizationId: 1, projectId: 1, incurredAt: -1 });

export type Expense = InferSchemaType<typeof expenseSchema>;
export type ExpenseDoc = HydratedDocument<Expense>;
export const ExpenseModel = model('Expense', expenseSchema);
