import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { DocumentType } from '@rockfort/shared';
import * as service from './document.service';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/authorize';
import { resolveTenant } from '../../middleware/tenant';
import { uploadDocument } from '../../middleware/upload';
import { buildReadScope, buildScope } from '../../common/scope';
import { asyncHandler } from '../../common/utils/asyncHandler';
import { AppError } from '../../common/errors/AppError';
import { ok, created, noContent } from '../../common/http';

const router = Router();
router.use(authenticate, resolveTenant);

router.get(
  '/project/:projectId',
  authorize('document:read'),
  asyncHandler(async (req: Request, res: Response) => {
    ok(res, await service.listDocuments(buildReadScope(req), req.params.projectId));
  }),
);

// multer runs first (parses multipart), then the handler persists metadata.
router.post(
  '/',
  authorize('document:upload'),
  (req: Request, res: Response, next: NextFunction) =>
    uploadDocument(req, res, (err: unknown) => (err ? next(err) : next())),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) throw AppError.badRequest('A file is required (field name: "file")');
    const projectId = req.body.projectId as string;
    if (!projectId) throw AppError.badRequest('projectId is required');
    const type = (req.body.type as DocumentType) ?? DocumentType.OTHER;
    created(res, await service.createDocument(buildScope(req), req.file, { projectId, type }));
  }),
);

router.get(
  '/:id/download',
  authorize('document:read'),
  asyncHandler(async (req: Request, res: Response) => {
    const { doc, absolute } = await service.getDownloadable(buildReadScope(req), req.params.id);
    res.download(absolute, doc.originalName);
  }),
);

router.delete(
  '/:id',
  authorize('document:delete'),
  asyncHandler(async (req: Request, res: Response) => {
    await service.deleteDocument(buildScope(req), req.params.id);
    noContent(res);
  }),
);

export const documentRouter = router;
