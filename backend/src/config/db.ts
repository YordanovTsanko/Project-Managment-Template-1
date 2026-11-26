import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

mongoose.set('strictQuery', true);

let transactionsSupported: boolean | null = null;

export async function connectDatabase(uri: string): Promise<typeof mongoose> {
  const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  transactionsSupported = await detectTransactionSupport();
  logger.info({ transactions: transactionsSupported }, 'MongoDB connected');
  return conn;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

/** Transactions require a replica set or sharded cluster (MongoDB Atlas, or a local `--replSet`). */
async function detectTransactionSupport(): Promise<boolean> {
  try {
    const db = mongoose.connection.db;
    if (!db) return false;
    const hello = (await db.admin().command({ hello: 1 })) as { setName?: string; msg?: string };
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

export function supportsTransactions(): boolean {
  return transactionsSupported === true;
}

export function dbState(): 'connected' | 'connecting' | 'disconnected' | 'disconnecting' {
  const states: ReadonlyArray<'disconnected' | 'connected' | 'connecting' | 'disconnecting'> = [
    'disconnected',
    'connected',
    'connecting',
    'disconnecting',
  ];
  return states[mongoose.connection.readyState as number] ?? 'disconnected';
}
