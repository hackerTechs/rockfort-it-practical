import Redis from 'ioredis';
import { env } from './env';
import { logger } from './logger';

/**
 * Redis is optional. When REDIS_URL is unset (e.g. in unit tests) the cache
 * degrades to a no-op so nothing depends on it being present.
 */
let client: Redis | null = null;

export function getRedis(): Redis | null {
  if (!env.REDIS_URL) return null;
  if (client) return client;

  client = new Redis(env.REDIS_URL, {
    lazyConnect: false,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
  });
  client.on('error', (err) => logger.warn({ err: err.message }, 'redis error'));
  client.on('connect', () => logger.info('✅ connected to Redis'));
  return client;
}

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    const c = getRedis();
    if (!c) return null;
    try {
      const raw = await c.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const c = getRedis();
    if (!c) return;
    try {
      await c.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      /* cache failures must never break a request */
    }
  },

  /** Invalidate every key matching a prefix (e.g. after a mutation). */
  async invalidatePrefix(prefix: string): Promise<void> {
    const c = getRedis();
    if (!c) return;
    try {
      const stream = c.scanStream({ match: `${prefix}*`, count: 100 });
      const keys: string[] = [];
      for await (const batch of stream) keys.push(...(batch as string[]));
      if (keys.length) await c.del(...keys);
    } catch {
      /* ignore */
    }
  },
};

export async function closeRedis(): Promise<void> {
  if (client) {
    await client.quit();
    client = null;
  }
}
