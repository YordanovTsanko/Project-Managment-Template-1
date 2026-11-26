import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/db.js';
import { User } from '../src/models/index.js';
import { hashPassword } from '../src/services/auth.service.js';
import type { PlatformRole } from '../src/types/index.js';

export const app = createApp();
export const api = () => request(app);

/** Connects to an isolated database per test file and wipes it between tests. */
export function useTestDatabase() {
  beforeAll(async () => {
    const base = inject('mongoUri');
    const url = new URL(base);
    url.pathname = `/planora_test_${randomUUID().slice(0, 8)}`;
    await connectDatabase(url.toString());
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  });
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

export const PASSWORD = 'Password123';

export interface TestUser {
  id: string;
  email: string;
  name: string;
  token: string;
  auth: { Authorization: string };
}

let counter = 0;
export async function createUser(role: PlatformRole = 'member', overrides: { email?: string; name?: string } = {}): Promise<TestUser> {
  counter += 1;
  const email = overrides.email ?? `user${counter}-${randomUUID().slice(0, 6)}@test.dev`;
  const name = overrides.name ?? `${role} user ${counter}`;
  await User.create({ name, email, role, passwordHash: await hashPassword(PASSWORD) });
  const res = await api().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  const token = res.body.data.accessToken as string;
  return { id: res.body.data.user.id, email, name, token, auth: { Authorization: `Bearer ${token}` } };
}

/** Creates a workspace owned by `owner` and adds the given users as members (directly, for test speed). */
export async function createWorkspace(owner: TestUser, members: Array<[TestUser, 'manager' | 'member']> = []) {
  const res = await api()
    .post('/api/workspaces')
    .set(owner.auth)
    .send({ name: `WS ${randomUUID().slice(0, 4)}` })
    .expect(201);
  const id = res.body.data.id as string;
  if (members.length) {
    const { Workspace } = await import('../src/models/index.js');
    await Workspace.updateOne(
      { _id: id },
      { $push: { members: { $each: members.map(([u, role]) => ({ user: new mongoose.Types.ObjectId(u.id), role })) } } },
    );
  }
  return id;
}

export async function createProject(workspaceId: string, by: TestUser, memberIds: string[] = [], extra: Record<string, unknown> = {}) {
  const res = await api()
    .post(`/api/workspaces/${workspaceId}/projects`)
    .set(by.auth)
    .send({ name: `Project ${randomUUID().slice(0, 4)}`, memberIds, ...extra })
    .expect(201);
  return res.body.data.id as string;
}

export async function createTask(projectId: string, by: TestUser, body: Record<string, unknown> = {}) {
  const res = await api()
    .post(`/api/projects/${projectId}/tasks`)
    .set(by.auth)
    .send({ title: `Task ${randomUUID().slice(0, 4)}`, ...body })
    .expect(201);
  return res.body.data as { id: string; position: number; status: string } & Record<string, unknown>;
}
