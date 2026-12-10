import type { Request, Response } from 'express';
import * as service from './approval.service';
import { buildReadScope, buildScope } from '../../common/scope';
import { ok } from '../../common/http';

export async function list(req: Request, res: Response): Promise<void> {
  const q = req.query as Record<string, string>;
  ok(
    res,
    await service.listApprovals(
      buildReadScope(req),
      { page: Number(q.page) || 1, limit: Number(q.limit) || 20, sort: q.sort },
      { status: q.status, type: q.type },
    ),
  );
}

export async function decide(req: Request, res: Response): Promise<void> {
  ok(res, await service.decide(buildScope(req), req.params.id, req.body));
}
