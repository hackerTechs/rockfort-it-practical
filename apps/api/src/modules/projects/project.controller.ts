import type { Request, Response } from 'express';
import * as service from './project.service';
import { requestMilestoneCompletion } from './milestone.service';
import { buildReadScope, buildScope } from '../../common/scope';
import { ok, created, noContent } from '../../common/http';

export async function list(req: Request, res: Response): Promise<void> {
  const { page, limit, search, sort } = req.query as Record<string, string>;
  const result = await service.listProjects(buildReadScope(req), {
    page: Number(page) || 1,
    limit: Number(limit) || 20,
    search,
    sort,
  });
  ok(res, result);
}

export async function getOne(req: Request, res: Response): Promise<void> {
  ok(res, await service.getProject(buildReadScope(req), req.params.id));
}

export async function create(req: Request, res: Response): Promise<void> {
  created(res, await service.createProject(buildScope(req), req.body));
}

export async function update(req: Request, res: Response): Promise<void> {
  ok(res, await service.updateProject(buildScope(req), req.params.id, req.body));
}

export async function remove(req: Request, res: Response): Promise<void> {
  await service.deleteProject(buildScope(req), req.params.id);
  noContent(res);
}

export async function requestMilestone(req: Request, res: Response): Promise<void> {
  created(
    res,
    await requestMilestoneCompletion(buildScope(req), req.params.id, req.params.milestoneId),
  );
}
