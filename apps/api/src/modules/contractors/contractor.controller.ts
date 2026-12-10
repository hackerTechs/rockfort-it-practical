import type { Request, Response } from 'express';
import * as contractors from './contractor.service';
import * as invoices from './invoice.service';
import { buildReadScope, buildScope } from '../../common/scope';
import { ok, created, noContent } from '../../common/http';

const listOpts = (req: Request) => {
  const q = req.query as Record<string, string>;
  return { page: Number(q.page) || 1, limit: Number(q.limit) || 20, search: q.search, sort: q.sort };
};

export async function list(req: Request, res: Response): Promise<void> {
  ok(res, await contractors.listContractors(buildReadScope(req), listOpts(req)));
}
export async function getOne(req: Request, res: Response): Promise<void> {
  ok(res, await contractors.getContractor(buildReadScope(req), req.params.id));
}
export async function create(req: Request, res: Response): Promise<void> {
  created(res, await contractors.createContractor(buildScope(req), req.body));
}
export async function update(req: Request, res: Response): Promise<void> {
  ok(res, await contractors.updateContractor(buildScope(req), req.params.id, req.body));
}
export async function remove(req: Request, res: Response): Promise<void> {
  await contractors.deleteContractor(buildScope(req), req.params.id);
  noContent(res);
}
export async function progress(req: Request, res: Response): Promise<void> {
  ok(res, await contractors.submitProgress(buildScope(req), req.body));
}

// Invoices
export async function listInvoices(req: Request, res: Response): Promise<void> {
  ok(res, await invoices.listInvoices(buildReadScope(req), listOpts(req)));
}
export async function createInvoice(req: Request, res: Response): Promise<void> {
  created(res, await invoices.createInvoice(buildScope(req), req.body));
}
