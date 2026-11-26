import { describe, expect, it } from 'vitest';
import { Comment, Project, Task, Workspace } from '../src/models/index.js';
import { api, createProject, createTask, createUser, createWorkspace, useTestDatabase } from './helpers.js';

useTestDatabase();

describe('workspaces & access control', () => {
  it('only admins and project managers can create workspaces', async () => {
    const member = await createUser('member');
    await api().post('/api/workspaces').set(member.auth).send({ name: 'Nope' }).expect(403);
    const pm = await createUser('project_manager');
    const res = await api().post('/api/workspaces').set(pm.auth).send({ name: 'Acme', description: 'x' }).expect(201);
    expect(res.body.data).toMatchObject({ name: 'Acme', myRole: 'owner', memberCount: 1 });
    const admin = await createUser('admin');
    await api().post('/api/workspaces').set(admin.auth).send({ name: 'Ops' }).expect(201);
  });

  it('isolates workspaces: outsiders get 404 for everything inside', async () => {
    const pm = await createUser('project_manager');
    const outsider = await createUser('project_manager');
    const ws = await createWorkspace(pm);
    const project = await createProject(ws, pm);
    const task = await createTask(project, pm);

    await api().get(`/api/workspaces/${ws}`).set(outsider.auth).expect(404);
    await api().get(`/api/workspaces/${ws}/members`).set(outsider.auth).expect(404);
    await api().get(`/api/workspaces/${ws}/projects`).set(outsider.auth).expect(404);
    await api().get(`/api/projects/${project}`).set(outsider.auth).expect(404);
    await api().get(`/api/projects/${project}/tasks`).set(outsider.auth).expect(404);
    await api().get(`/api/tasks/${task.id}`).set(outsider.auth).expect(404);
    await api().patch(`/api/tasks/${task.id}`).set(outsider.auth).send({ title: 'hacked' }).expect(404);
    await api().post(`/api/tasks/${task.id}/comments`).set(outsider.auth).send({ body: 'hi' }).expect(404);
    await api().get(`/api/dashboard?workspaceId=${ws}`).set(outsider.auth).expect(404);

    const list = await api().get('/api/workspaces').set(outsider.auth).expect(200);
    expect(list.body.data).toHaveLength(0);
  });

  it('lets managers edit but not plain members; only the owner deletes', async () => {
    const pm = await createUser('project_manager');
    const manager = await createUser();
    const member = await createUser();
    const ws = await createWorkspace(pm, [
      [manager, 'manager'],
      [member, 'member'],
    ]);
    await api().patch(`/api/workspaces/${ws}`).set(member.auth).send({ name: 'Member edit' }).expect(403);
    await api().patch(`/api/workspaces/${ws}`).set(manager.auth).send({ name: 'Manager edit' }).expect(200);
    await api().delete(`/api/workspaces/${ws}`).set(manager.auth).expect(403);
    await api().patch(`/api/workspaces/${ws}`).set(pm.auth).send({ owner: member.id }).expect(400);
  });

  it('deletes a workspace with all its children (no orphans)', async () => {
    const pm = await createUser('project_manager');
    const ws = await createWorkspace(pm);
    const project = await createProject(ws, pm);
    const task = await createTask(project, pm);
    await api().post(`/api/tasks/${task.id}/comments`).set(pm.auth).send({ body: 'note' }).expect(201);

    await api().delete(`/api/workspaces/${ws}`).set(pm.auth).expect(200);
    expect(await Workspace.countDocuments({ _id: ws })).toBe(0);
    expect(await Project.countDocuments({ workspace: ws })).toBe(0);
    expect(await Task.countDocuments({ workspace: ws })).toBe(0);
    expect(await Comment.countDocuments({ workspace: ws })).toBe(0);
  });

  it('manages members: roles, removal, and member search with pagination', async () => {
    const pm = await createUser('project_manager', { name: 'Owner Person' });
    const a = await createUser('member', { name: 'Alice Anders' });
    const b = await createUser('member', { name: 'Bob Brown' });
    const ws = await createWorkspace(pm, [
      [a, 'member'],
      [b, 'member'],
    ]);
    const search = await api().get(`/api/workspaces/${ws}/members?q=alice`).set(a.auth).expect(200);
    expect(search.body.data).toHaveLength(1);
    expect(search.body.data[0].user.name).toBe('Alice Anders');

    const page = await api().get(`/api/workspaces/${ws}/members?limit=2&page=2`).set(pm.auth).expect(200);
    expect(page.body.meta).toMatchObject({ page: 2, limit: 2, total: 3, totalPages: 2 });
    expect(page.body.data).toHaveLength(1);

    await api().patch(`/api/workspaces/${ws}/members/${b.id}`).set(a.auth).send({ role: 'manager' }).expect(403);
    await api().patch(`/api/workspaces/${ws}/members/${b.id}`).set(pm.auth).send({ role: 'manager' }).expect(200);
    await api().patch(`/api/workspaces/${ws}/members/${pm.id}`).set(pm.auth).send({ role: 'member' }).expect(403);
    await api().patch(`/api/workspaces/${ws}/members/${b.id}`).set(pm.auth).send({ role: 'owner' }).expect(400);

    const project = await createProject(ws, pm, [a.id]);
    const task = await createTask(project, pm, { assignee: a.id });
    await api().delete(`/api/workspaces/${ws}/members/${a.id}`).set(pm.auth).expect(200);
    await api().get(`/api/workspaces/${ws}`).set(a.auth).expect(404);
    expect((await Task.findById(task.id))?.assignee).toBeNull();
    expect((await Project.findById(project))?.members.map(String)).not.toContain(a.id);
  });

  it('shows a member profile with only tasks the viewer can see', async () => {
    const pm = await createUser('project_manager');
    const a = await createUser();
    const b = await createUser();
    const ws = await createWorkspace(pm, [
      [a, 'member'],
      [b, 'member'],
    ]);
    const shared = await createProject(ws, pm, [a.id, b.id]);
    const privateToA = await createProject(ws, pm, [a.id]);
    await createTask(shared, pm, { assignee: a.id, title: 'Shared work' });
    await createTask(privateToA, pm, { assignee: a.id, title: 'Secret work' });

    const asB = await api().get(`/api/workspaces/${ws}/members/${a.id}`).set(b.auth).expect(200);
    expect(asB.body.data.tasks.map((t: { title: string }) => t.title)).toEqual(['Shared work']);
    const asPm = await api().get(`/api/workspaces/${ws}/members/${a.id}`).set(pm.auth).expect(200);
    expect(asPm.body.data.tasks).toHaveLength(2);
  });
});
