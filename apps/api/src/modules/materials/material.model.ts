import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

/**
 * Inventory invariant (always true, enforced by atomic updates):
 *   availableQuantity = totalQuantity - reservedQuantity - consumedQuantity
 *   availableQuantity >= 0  and  reservedQuantity >= 0
 *
 * `availableQuantity` is stored (not derived at read time) specifically so a
 * conditional `findOneAndUpdate({ availableQuantity: { $gte: qty } }, { $inc })`
 * can reserve stock atomically and reject over-allocation under concurrency.
 */
const materialSchema = new Schema({
  ...tenantFields,
  name: { type: String, required: true, trim: true },
  sku: { type: String, required: true, trim: true },
  unit: { type: String, required: true, trim: true },
  unitCost: { type: Number, required: true, min: 0 },
  totalQuantity: { type: Number, required: true, min: 0 },
  reservedQuantity: { type: Number, default: 0, min: 0 },
  consumedQuantity: { type: Number, default: 0, min: 0 },
  availableQuantity: { type: Number, required: true, min: 0 },
  reorderLevel: { type: Number, default: 0, min: 0 },
});
materialSchema.plugin(basePlugin);

materialSchema.index({ organizationId: 1, sku: 1 }, { unique: true });
materialSchema.index({ organizationId: 1, name: 'text', sku: 'text' });

export type Material = InferSchemaType<typeof materialSchema>;
export type MaterialDoc = HydratedDocument<Material>;
export const MaterialModel = model('Material', materialSchema);
