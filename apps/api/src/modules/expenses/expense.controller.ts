import type { Request, Response } from 'express';
import * as service from './expense.service';
import { buildReadScope, buildScope } from '../../common/scope';
import { ok, created } from '../../common/http';

export async function list(req: Request, res: Response): Promise<void> {
  const q = req.query as Record<string, string>;
  ok(
    res,
    await service.listExpenses(
      buildReadScope(req),
      { page: Number(q.page) || 1, limit: Number(q.limit) || 20, sort: q.sort },
      q.projectId,
    ),
  );
}

export async function create(req: Request, res: Response): Promise<void> {
  created(res, await service.createExpense(buildScope(req), req.body));
}
