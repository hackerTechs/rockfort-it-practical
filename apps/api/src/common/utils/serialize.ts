/**
 * Normalise a `.lean()` document for the API boundary. Lean queries skip the
 * schema's toJSON transform, so they return raw `_id`/`__v`. This maps `_id` → a
 * string `id`, drops `__v`, and recurses into embedded `_id`s (e.g. a project's
 * phases and milestones) so the client sees a consistent `id` everywhere.
 */
export function serializeDoc<T extends Record<string, unknown>>(doc: T): T {
  if (!doc || typeof doc !== 'object') return doc;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc)) {
    if (key === '__v') continue;
    if (key === '_id') {
      out.id = String(value);
      continue;
    }
    out[key] = normalizeValue(value);
  }
  return out as T;
}

function normalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (value && typeof value === 'object') {
    // ObjectId / Date / Buffer have a constructor other than plain Object.
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype && '_id' in (value as Record<string, unknown>)) {
      return serializeDoc(value as Record<string, unknown>);
    }
  }
  return value;
}

export function serializeList<T extends Record<string, unknown>>(docs: T[]): T[] {
  return docs.map(serializeDoc);
}
