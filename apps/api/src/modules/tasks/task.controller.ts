import type { Request, Response } from 'express';
import * as service from './task.service';
import { buildReadScope, buildScope } from '../../common/scope';
import { ok, created, noContent } from '../../common/http';

export async function board(req: Request, res: Response): Promise<void> {
  ok(res, await service.listTasksByProject(buildReadScope(req), req.params.projectId));
}

export async function list(req: Request, res: Response): Promise<void> {
  const q = req.query as Record<string, string>;
  ok(
    res,
    await service.searchTasks(buildReadScope(req), {
      page: Number(q.page) || 1,
      limit: Number(q.limit) || 20,
      search: q.search,
      sort: q.sort,
      status: q.status,
      projectId: q.projectId,
    }),
  );
}

export async function create(req: Request, res: Response): Promise<void> {
  created(res, await service.createTask(buildScope(req), req.body));
}

export async function update(req: Request, res: Response): Promise<void> {
  ok(res, await service.updateTask(buildScope(req), req.params.id, req.body));
}

export async function move(req: Request, res: Response): Promise<void> {
  ok(res, await service.moveTask(buildScope(req), req.params.id, req.body));
}

export async function comment(req: Request, res: Response): Promise<void> {
  ok(res, await service.addComment(buildScope(req), req.params.id, req.body.body));
}

export async function remove(req: Request, res: Response): Promise<void> {
  await service.deleteTask(buildScope(req), req.params.id);
  noContent(res);
}
