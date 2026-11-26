import type { TestProject } from 'vitest/node';

/**
 * Uses MONGODB_TEST_URI when provided (e.g. a local `mongod --replSet rs0`),
 * otherwise starts an in-memory replica set with mongodb-memory-server so the
 * suite runs real MongoDB queries and transactions with zero setup.
 */
export default async function setup(project: TestProject) {
  let uri = process.env.MONGODB_TEST_URI;
  let stop: (() => Promise<unknown>) | undefined;
  if (!uri) {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    uri = replSet.getUri();
    stop = () => replSet.stop();
  }
  project.provide('mongoUri', uri);
  return async () => {
    await stop?.();
  };
}

declare module 'vitest' {
  export interface ProvidedContext {
    mongoUri: string;
  }
}
