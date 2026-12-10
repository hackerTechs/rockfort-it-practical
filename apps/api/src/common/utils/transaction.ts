import mongoose, { type ClientSession } from 'mongoose';
import { logger } from '../../config/logger';

/**
 * Run `work` inside a MongoDB transaction when the deployment supports one
 * (replica set / sharded), and transparently fall back to a session-less run on
 * a standalone server. This keeps multi-document consistency in production while
 * not hard-failing in a plain `mongod`.
 *
 * The atomic correctness of inventory reservation does NOT depend on the
 * transaction — that is guaranteed by the conditional `findOneAndUpdate` guard.
 * The transaction only makes the "reserve + create request record" pair
 * all-or-nothing.
 */
export async function withTransaction<T>(
  work: (session: ClientSession | undefined) => Promise<T>,
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const noReplicaSet =
      message.includes('Transaction numbers are only allowed') ||
      message.includes('replica set') ||
      message.includes('not supported');
    if (noReplicaSet) {
      logger.warn('transactions unavailable on this deployment — running without a session');
      return work(undefined);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
