import mongoose, { type ClientSession } from 'mongoose';
import { supportsTransactions } from '../config/db.js';

/**
 * Runs `fn` inside a MongoDB transaction when the deployment supports it
 * (replica set / Atlas). On a standalone server it runs without a session so
 * local development still works; the operations are ordered children-first so
 * a failure never leaves records pointing at a deleted parent.
 */
export async function withTransaction<T>(fn: (session: ClientSession | undefined) => Promise<T>): Promise<T> {
  if (!supportsTransactions()) return fn(undefined);
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
