import type { Model, SortOrder } from 'mongoose';
import type { Paginated } from '@rockfort/shared';
import { serializeList } from './serialize';

type Filter = Record<string, unknown>;

export interface ListOptions {
  page: number;
  limit: number;
  search?: string;
  sort?: string;
  /** Fields the `search` term is matched against (case-insensitive regex). */
  searchFields?: string[];
  /** Extra filters merged into the query (already tenant-scoped by the caller). */
  filter?: Record<string, unknown>;
  /** Mongoose populate paths. */
  populate?: string[];
}

/** Parse a `sort` string like "-createdAt" / "name" into a Mongoose sort object. */
export function parseSort(sort?: string): Record<string, SortOrder> {
  if (!sort) return { createdAt: -1 };
  const out: Record<string, SortOrder> = {};
  for (const token of sort.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (token.startsWith('-')) out[token.slice(1)] = -1;
    else out[token] = 1;
  }
  return Object.keys(out).length ? out : { createdAt: -1 };
}

/**
 * Server-side search + sort + filter + pagination executed with two queries
 * (count + page). The caller passes an already tenant-scoped `filter`, so this
 * never leaks across organizations.
 */
export async function paginate<T>(
  model: Model<T>,
  opts: ListOptions,
): Promise<Paginated<T>> {
  const page = Math.max(1, opts.page || 1);
  const limit = Math.min(100, Math.max(1, opts.limit || 20));

  const query: Filter = { ...(opts.filter ?? {}) };

  if (opts.search && opts.searchFields?.length) {
    const rx = new RegExp(escapeRegex(opts.search), 'i');
    query.$or = opts.searchFields.map((f) => ({ [f]: rx }));
  }

  const sort = parseSort(opts.sort);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let dataQuery = model
    .find(query as any)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit);

  for (const path of opts.populate ?? []) dataQuery = dataQuery.populate(path);

  const [data, total] = await Promise.all([
    dataQuery.lean<T[]>().exec(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    model.countDocuments(query as any).exec(),
  ]);

  return {
    data: serializeList(data as Record<string, unknown>[]) as T[],
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
