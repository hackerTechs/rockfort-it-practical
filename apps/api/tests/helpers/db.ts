import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../../src/config/db';

let replset: MongoMemoryReplSet | null = null;

/**
 * Start an in-memory MongoDB **replica set** (single node). The replica set is
 * required so the inventory flow's transactions run exactly as in production.
 */
export async function startTestDb(): Promise<void> {
  replset = await MongoMemoryReplSet.create({
    // mongodb-memory-server 12 manages the replica set with a v7 driver that
    // needs a server >= 8.0; mongoose's patched v6 driver is happy with it too.
    binary: { version: process.env.MONGOMS_VERSION ?? '8.0.4' },
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await connectDatabase(replset.getUri());
}

export async function stopTestDb(): Promise<void> {
  await disconnectDatabase();
  if (replset) await replset.stop();
  replset = null;
}

/** Wipe all collections between tests for isolation. */
export async function clearTestDb(): Promise<void> {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}
