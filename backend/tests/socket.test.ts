import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSocketServer } from '../src/sockets/index.js';
import { realtime } from '../src/sockets/realtime.js';
import { api, app, createProject, createTask, createUser, createWorkspace, useTestDatabase } from './helpers.js';

useTestDatabase();

let http: HttpServer;
let url: string;
const sockets: Socket[] = [];

beforeAll(async () => {
  http = createServer(app);
  createSocketServer(http);
  await new Promise<void>((r) => http.listen(0, r));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});
afterAll(async () => {
  sockets.forEach((s) => s.disconnect());
  await realtime.server?.close();
  realtime.attach(null);
  await new Promise((r) => http.close(r));
});

function client(token?: string) {
  const s = connect(url, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false, forceNew: true });
  sockets.push(s);
  return s;
}
const connected = (s: Socket) =>
  new Promise<void>((resolve, reject) => {
    s.once('connect', () => resolve());
    s.once('connect_error', (e) => reject(e));
  });
const join = (s: Socket, event: string, id: string) => s.emitWithAck(event, id) as Promise<{ ok: boolean; error?: string }>;
const next = <T>(s: Socket, event: string, ms = 3000) =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    s.once(event, (p: T) => {
      clearTimeout(t);
      resolve(p);
    });
  });

describe('socket.io', () => {
  it('rejects unauthenticated and invalid connections', async () => {
    await expect(connected(client())).rejects.toThrow('UNAUTHORIZED');
    await expect(connected(client('garbage'))).rejects.toThrow('UNAUTHORIZED');
  });

  it('authorizes room joins and only delivers project events to authorized users', async () => {
    const pm = await createUser('project_manager');
    const member = await createUser();
    const outsider = await createUser('project_manager');
    const ws = await createWorkspace(pm, [[member, 'member']]);
    const project = await createProject(ws, pm, [member.id]);

    const sMember = client(member.token);
    const sOutsider = client(outsider.token);
    await Promise.all([connected(sMember), connected(sOutsider)]);

    expect(await join(sMember, 'project:join', project)).toEqual({ ok: true });
    expect(await join(sOutsider, 'project:join', project)).toEqual({ ok: false, error: 'FORBIDDEN' });
    expect(await join(sOutsider, 'workspace:join', ws)).toEqual({ ok: false, error: 'FORBIDDEN' });
    expect(await join(sMember, 'project:join', 'not-an-id')).toEqual({ ok: false, error: 'INVALID_ID' });

    let outsiderGotEvent = false;
    sOutsider.on('task:created', () => (outsiderGotEvent = true));

    const created = next<{ title: string }>(sMember, 'task:created');
    const notification = next<{ type: string; title: string }>(sMember, 'notification:new');
    const t = await createTask(project, pm, { title: 'Realtime task', assignee: member.id });
    expect((await created).title).toBe('Realtime task');
    expect(await notification).toMatchObject({ type: 'task.assigned', title: 'New task: Realtime task' });

    const updated = next<{ status: string }>(sMember, 'task:updated');
    const activity = next<{ type: string }>(sMember, 'activity:new');
    await api().patch(`/api/tasks/${t.id}/move`).set(pm.auth).send({ status: 'in_review', prevTaskId: null, nextTaskId: null }).expect(200);
    expect((await updated).status).toBe('in_review');
    expect((await activity).type).toBe('task.status_changed');

    const comment = next<{ taskId: string; comment: { body: string } }>(sMember, 'comment:created');
    await api().post(`/api/tasks/${t.id}/comments`).set(pm.auth).send({ body: 'Live comment' }).expect(201);
    expect((await comment).comment.body).toBe('Live comment');

    await new Promise((r) => setTimeout(r, 200));
    expect(outsiderGotEvent).toBe(false);
  });

  it('removes sockets from project rooms when access is revoked', async () => {
    const pm = await createUser('project_manager');
    const member = await createUser();
    const ws = await createWorkspace(pm, [[member, 'member']]);
    const project = await createProject(ws, pm, [member.id]);
    const s = client(member.token);
    await connected(s);
    expect(await join(s, 'project:join', project)).toEqual({ ok: true });
    await api().delete(`/api/projects/${project}/members/${member.id}`).set(pm.auth).expect(200);

    let received = false;
    s.on('task:created', () => (received = true));
    await createTask(project, pm);
    await new Promise((r) => setTimeout(r, 300));
    expect(received).toBe(false);
    expect(await join(s, 'project:join', project)).toEqual({ ok: false, error: 'FORBIDDEN' });
  });
});
