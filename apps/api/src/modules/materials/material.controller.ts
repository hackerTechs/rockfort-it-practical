import type { Request, Response } from 'express';
import * as service from './material.service';
import { buildReadScope, buildScope } from '../../common/scope';
import { ok, created, noContent } from '../../common/http';

const listOpts = (req: Request) => {
  const q = req.query as Record<string, string>;
  return { page: Number(q.page) || 1, limit: Number(q.limit) || 20, search: q.search, sort: q.sort };
};

export async function list(req: Request, res: Response): Promise<void> {
  ok(res, await service.listMaterials(buildReadScope(req), listOpts(req)));
}

export async function create(req: Request, res: Response): Promise<void> {
  created(res, await service.createMaterial(buildScope(req), req.body));
}

export async function adjust(req: Request, res: Response): Promise<void> {
  ok(res, await service.adjustStock(buildScope(req), req.params.id, req.body.delta, req.body.reason));
}

export async function requestMaterial(req: Request, res: Response): Promise<void> {
  created(res, await service.createMaterialRequest(buildScope(req), req.body));
}

export async function listRequests(req: Request, res: Response): Promise<void> {
  ok(res, await service.listMaterialRequests(buildReadScope(req), listOpts(req)));
}

export async function cancelRequest(req: Request, res: Response): Promise<void> {
  await service.cancelMaterialRequest(buildScope(req), req.params.id);
  noContent(res);
}
