import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { DocumentType } from '@rockfort/shared';
import { basePlugin, tenantFields } from '../../common/mongoose/plugins';

const documentSchema = new Schema({
  ...tenantFields,
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  type: { type: String, enum: Object.values(DocumentType), default: DocumentType.OTHER },
  // Stored (random) filename on disk — never the user-supplied name.
  filename: { type: String, required: true },
  originalName: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
});
documentSchema.plugin(basePlugin);

documentSchema.index({ organizationId: 1, projectId: 1, createdAt: -1 });

export type DocumentEntity = InferSchemaType<typeof documentSchema>;
export type DocumentDoc = HydratedDocument<DocumentEntity>;
export const DocumentModel = model('Document', documentSchema);
