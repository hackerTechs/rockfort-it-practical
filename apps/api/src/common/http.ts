import type { Response } from 'express';

/** Consistent success envelope. Lists already return the Paginated<T> shape. */
export function ok<T>(res: Response, data: T, status = 200): Response {
  return res.status(status).json(data);
}

export function created<T>(res: Response, data: T): Response {
  return res.status(201).json(data);
}

export function noContent(res: Response): Response {
  return res.status(204).send();
}
