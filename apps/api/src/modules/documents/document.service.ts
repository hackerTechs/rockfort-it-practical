import fs from 'node:fs/promises';
import path from 'node:path';
import { Types } from 'mongoose';
import { AuditAction, DocumentType } from '@rockfort/shared';
import { DocumentModel } from './document.model';
import { AppError } from '../../common/errors/AppError';
import type { RequestScope } from '../../common/scope';
import { assertProjectAccess } from '../../common/policy';
import { serializeList } from '../../common/utils/serialize';
import { recordActivity } from '../activity/activity.service';
import { UPLOAD_ROOT } from '../../middleware/upload';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;

export async function createDocument(
  scope: RequestScope,
  file: Express.Multer.File,
  meta: { projectId: string; type: DocumentType },
) {
  await assertProjectAccess(scope.user, meta.projectId);
  const doc = await DocumentModel.create({
    organizationId: scope.orgId,
    projectId: new Types.ObjectId(meta.projectId),
    type: meta.type,
    filename: file.filename,
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    uploadedBy: new Types.ObjectId(scope.user.id),
  });
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.CREATE,
    resourceType: 'Document',
    resourceId: doc._id,
    summary: `Uploaded "${file.originalname}"`,
  });
  return doc.toJSON();
}

export async function listDocuments(scope: ReadScope, projectId: string) {
  if (!Types.ObjectId.isValid(projectId)) throw AppError.badRequest('Invalid project id');
  await assertProjectAccess(scope.user, projectId);
  const docs = await DocumentModel.find({ ...scope.tenantFilter, projectId })
    .sort({ createdAt: -1 })
    .lean();
  return serializeList(docs as unknown as Record<string, unknown>[]);
}

/** Resolve a document for download after checking tenant + project access. */
export async function getDownloadable(scope: ReadScope, id: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest('Invalid document id');
  const doc = await DocumentModel.findOne({ _id: id, ...scope.tenantFilter });
  if (!doc) throw AppError.notFound('Document not found');
  await assertProjectAccess(scope.user, doc.projectId);
  // Guard against path traversal — filename is server-generated, but double-check.
  const absolute = path.resolve(UPLOAD_ROOT, doc.filename);
  if (!absolute.startsWith(UPLOAD_ROOT)) throw AppError.forbidden('Invalid file path');
  return { doc, absolute };
}

export async function deleteDocument(scope: RequestScope, id: string) {
  const doc = await DocumentModel.findOneAndDelete({ _id: id, ...scope.tenantFilter });
  if (!doc) throw AppError.notFound('Document not found');
  await fs.rm(path.resolve(UPLOAD_ROOT, doc.filename), { force: true }).catch(() => undefined);
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.DELETE,
    resourceType: 'Document',
    resourceId: doc._id,
    summary: `Deleted "${doc.originalName}"`,
  });
}
