import { describe, expect, it } from 'vitest';
import { Activity, Comment, Project, Task } from '../src/models/index.js';
import { api, createProject, createTask, createUser, createWorkspace, useTestDatabase } from './helpers.js';

useTestDatabase();

async function setup() {
  const pm = await createUser('project_manager');
  const member = await createUser();
  const other = await createUser();
  const ws = await createWorkspace(pm, [
    [member, 'member'],
    [other, 'member'],
  ]);
  return { pm, member, other, ws };
}

describe('projects', () => {
  it('creates, reads, updates and validates projects', async () => {
    const { pm, member, ws } = await setup();
    const bad = await api()
      .post(`/api/workspaces/${ws}/projects`)
      .set(pm.auth)
      .send({ name: 'Dates', startDate: '2026-05-10', dueDate: '2026-05-01' })
      .expect(400);
    expect(bad.body.error.details[0].path).toBe('dueDate');

    await api().post(`/api/workspaces/${ws}/projects`).set(member.auth).send({ name: 'Member project' }).expect(403);

    const res = await api()
      .post(`/api/workspaces/${ws}/projects`)
      .set(pm.auth)
      .send({
        name: 'Website',
        description: 'Redesign',
        color: '#123456',
        memberIds: [member.id],
        startDate: '2026-01-01',
        dueDate: '2026-03-01',
      })
      .expect(201);
    const id = res.body.data.id;
    expect(res.body.data.members).toHaveLength(2);
    expect(res.body.data.progress).toBe(0);

    const got = await api().get(`/api/projects/${id}`).set(member.auth).expect(200);
    expect(got.body.data).toMatchObject({ name: 'Website', canManage: false, myRole: 'member' });

    await api().patch(`/api/projects/${id}`).set(member.auth).send({ name: 'Hijack' }).expect(403);
    const upd = await api().patch(`/api/projects/${id}`).set(pm.auth).send({ name: 'Website 2', status: 'on_hold' }).expect(200);
    expect(upd.body.data).toMatchObject({ name: 'Website 2', status: 'on_hold' });
    await api().patch(`/api/projects/${id}`).set(pm.auth).send({ workspace: ws }).expect(400);
    expect(await Activity.countDocuments({ project: id, type: 'project.updated' })).toBe(1);
  });

  it('hides projects from workspace members who are not project members', async () => {
    const { pm, member, other, ws } = await setup();
    const id = await createProject(ws, pm, [member.id]);
    await api().get(`/api/projects/${id}`).set(other.auth).expect(404);
    const list = await api().get(`/api/workspaces/${ws}/projects`).set(other.auth).expect(200);
    expect(list.body.data).toHaveLength(0);
    const asMember = await api().get(`/api/workspaces/${ws}/projects`).set(member.auth).expect(200);
    expect(asMember.body.data).toHaveLength(1);
  });

  it('adds and removes project members (workspace members only)', async () => {
    const { pm, member, other, ws } = await setup();
    const outsider = await createUser();
    const id = await createProject(ws, pm);
    await api().post(`/api/projects/${id}/members`).set(pm.auth).send({ userId: outsider.id }).expect(400);
    await api().post(`/api/projects/${id}/members`).set(member.auth).send({ userId: other.id }).expect(404);
    await api().post(`/api/projects/${id}/members`).set(pm.auth).send({ userId: member.id }).expect(200);
    await api().get(`/api/projects/${id}`).set(member.auth).expect(200);
    const t = await createTask(id, pm, { assignee: member.id });
    await api().delete(`/api/projects/${id}/members/${pm.id}`).set(pm.auth).expect(400);
    await api().delete(`/api/projects/${id}/members/${member.id}`).set(pm.auth).expect(200);
    await api().get(`/api/projects/${id}`).set(member.auth).expect(404);
    expect((await Task.findById(t.id))?.assignee).toBeNull();
  });

  it('archives (read-only) and restores a project', async () => {
    const { pm, ws } = await setup();
    const id = await createProject(ws, pm);
    await api().post(`/api/projects/${id}/archive`).set(pm.auth).expect(200);
    const active = await api().get(`/api/workspaces/${ws}/projects`).set(pm.auth).expect(200);
    expect(active.body.data).toHaveLength(0);
    const archived = await api().get(`/api/workspaces/${ws}/projects?archived=true`).set(pm.auth).expect(200);
    expect(archived.body.data[0].archived).toBe(true);
    await api().post(`/api/projects/${id}/tasks`).set(pm.auth).send({ title: 'New task' }).expect(400);
    await api().post(`/api/projects/${id}/unarchive`).set(pm.auth).expect(200);
    await api().post(`/api/projects/${id}/tasks`).set(pm.auth).send({ title: 'New task' }).expect(201);
  });

  it('deletes a project and its tasks, comments and activity', async () => {
    const { pm, ws } = await setup();
    const id = await createProject(ws, pm);
    const t = await createTask(id, pm);
    await api().post(`/api/tasks/${t.id}/comments`).set(pm.auth).send({ body: 'hello' }).expect(201);
    await api().delete(`/api/projects/${id}`).set(pm.auth).expect(200);
    expect(await Project.countDocuments({ _id: id })).toBe(0);
    expect(await Task.countDocuments({ project: id })).toBe(0);
    expect(await Comment.countDocuments({ project: id })).toBe(0);
    expect(await Activity.countDocuments({ project: id })).toBe(0);
  });

  it('searches, filters, sorts and paginates projects; computes progress from tasks', async () => {
    const { pm, ws } = await setup();
    for (const name of ['Alpha launch', 'Beta portal', 'Gamma launch']) {
      await api().post(`/api/workspaces/${ws}/projects`).set(pm.auth).send({ name }).expect(201);
    }
    const search = await api().get(`/api/workspaces/${ws}/projects?q=launch&sort=name`).set(pm.auth).expect(200);
    expect(search.body.data.map((p: { name: string }) => p.name)).toEqual(['Alpha launch', 'Gamma launch']);
    const page = await api().get(`/api/workspaces/${ws}/projects?limit=2&page=2&sort=name`).set(pm.auth).expect(200);
    expect(page.body.data.map((p: { name: string }) => p.name)).toEqual(['Gamma launch']);
    expect(page.body.meta.total).toBe(3);
    await api().get(`/api/workspaces/${ws}/projects?limit=1000`).set(pm.auth).expect(400);
    await api().get(`/api/workspaces/${ws}/projects?status=bogus`).set(pm.auth).expect(400);

    const pid = search.body.data[0].id;
    const t1 = await createTask(pid, pm);
    await createTask(pid, pm);
    await api().patch(`/api/tasks/${t1.id}`).set(pm.auth).send({ status: 'done' }).expect(200);
    const p = await api().get(`/api/projects/${pid}`).set(pm.auth).expect(200);
    expect(p.body.data.progress).toBe(50);
    const stats = await api().get(`/api/projects/${pid}/stats`).set(pm.auth).expect(200);
    expect(stats.body.data.byStatus).toEqual({ todo: 1, done: 1 });
    const activity = await api().get(`/api/projects/${pid}/activity`).set(pm.auth).expect(200);
    expect(activity.body.data.map((a: { type: string }) => a.type)).toEqual(
      expect.arrayContaining(['project.created', 'task.created', 'task.completed']),
    );
  });
});
