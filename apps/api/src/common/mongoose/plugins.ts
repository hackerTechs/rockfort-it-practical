import { Schema } from 'mongoose';

/**
 * Normalise JSON output across all models: expose `id`, drop `_id`/`__v`, and
 * leave the real `version` field (optimistic token) alone.
 */
export function basePlugin(schema: Schema): void {
  schema.set('timestamps', true);
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = ret._id?.toString();
      delete ret._id;
      return ret;
    },
  });
  schema.set('toObject', { virtuals: true });
}

/**
 * Tenant field: every tenant-scoped model spreads this into its schema literal so
 * `organizationId` is part of the inferred document type (a plugin that *adds*
 * fields is invisible to InferSchemaType). Compound indexes in each model lead
 * with this field, so all scoped queries hit an index and isolation is cheap.
 */
export const tenantFields = {
  organizationId: {
    type: Schema.Types.ObjectId,
    ref: 'Organization',
    required: true,
    index: true,
  },
} as const;
