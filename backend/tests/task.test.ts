import { describe, expect, it } from 'vitest';
import { Activity, Comment, Notification, Task } from '../src/models/index.js';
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
  const project = await createProject(ws, pm, [member.id, other.id]);
  return { pm, member, other, ws, project };
}

const titlesOf = (res: { body: { data: Array<{ title: string }> } }) => res.body.data.map((t) => t.title);

describe('task CRUD & permissions', () => {
  it('managers create tasks; members cannot; input is validated', async () => {
    const { pm, member, project } = await setup();
    await api().post(`/api/projects/${project}/tasks`).set(member.auth).send({ title: 'Nope' }).expect(403);
    const bad = await api()
      .post(`/api/projects/${project}/tasks`)
      .set(pm.auth)
      .send({ title: 'x', priority: 'extreme', labels: ['ok', 'bad<script>'] })
      .expect(400);
    expect(bad.body.error.details.map((d: { path: string }) => d.path)).toEqual(expect.arrayContaining(['title', 'priority', 'labels.1']));
    await api()
      .post(`/api/projects/${project}/tasks`)
      .set(pm.auth)
      .send({ title: 'Injection', assignee: { $ne: null } })
      .expect(400);

    const res = await api()
      .post(`/api/projects/${project}/tasks`)
      .set(pm.auth)
      .send({
        title: 'Design login',
        description: 'Figma',
        priority: 'high',
        labels: ['Design', 'design', 'UX'],
        dueDate: '2030-01-10',
        assignee: member.id,
      })
      .expect(201);
    expect(res.body.data).toMatchObject({ title: 'Design login', status: 'todo', priority: 'high', labels: ['design', 'ux'] });
    expect(res.body.data.assignee.id).toBe(member.id);
    expect(res.body.data.creator.id).toBe(pm.id);

    const got = await api().get(`/api/tasks/${res.body.data.id}`).set(member.auth).expect(200);
    expect(got.body.data.permissions).toEqual({
      editableFields: ['status', 'title', 'description', 'labels', 'startDate'],
      canDelete: false,
      canManage: false,
    });
  });

  it('assignee must be a project member, and assignment creates activity + notification', async () => {
    const { pm, member, ws } = await setup();
    const soloProject = await createProject(ws, pm);
    const err = await api()
      .post(`/api/projects/${soloProject}/tasks`)
      .set(pm.auth)
      .send({ title: 'Lonely', assignee: member.id })
      .expect(400);
    expect(err.body.error.details[0]).toEqual({ path: 'assignee', message: 'Assignee must be a member of this project' });

    await api().post(`/api/projects/${soloProject}/members`).set(pm.auth).send({ userId: member.id }).expect(200);
    const ok = await createTask(soloProject, pm, { assignee: member.id });
    expect(await Activity.countDocuments({ task: ok.id, type: 'task.assigned' })).toBe(1);
    const n = await Notification.findOne({ user: member.id, type: 'task.assigned' }).lean();
    expect(n?.link).toBe(`/projects/${soloProject}?task=${ok.id}`);
  });

  it('members may change status but not priority/assignee/due date of tasks', async () => {
    const { pm, member, other, project } = await setup();
    const t = await createTask(project, pm, { assignee: member.id });
    await api().patch(`/api/tasks/${t.id}`).set(other.auth).send({ status: 'in_progress' }).expect(200);
    const denied = await api().patch(`/api/tasks/${t.id}`).set(member.auth).send({ priority: 'urgent' }).expect(403);
    expect(denied.body.error.message).toMatch(/priority/);
    await api().patch(`/api/tasks/${t.id}`).set(member.auth).send({ assignee: other.id }).expect(403);
    await api().patch(`/api/tasks/${t.id}`).set(member.auth).send({ dueDate: '2030-01-01' }).expect(403);
    // The assignee may edit descriptive fields; another member may not.
    await api()
      .patch(`/api/tasks/${t.id}`)
      .set(member.auth)
      .send({ description: 'Updated by assignee', labels: ['wip'] })
      .expect(200);
    await api().patch(`/api/tasks/${t.id}`).set(other.auth).send({ description: 'Not mine' }).expect(403);
    await api().patch(`/api/tasks/${t.id}`).set(member.auth).send({ project: project }).expect(400);
    await api().delete(`/api/tasks/${t.id}`).set(member.auth).expect(403);
  });

  it('tracks assignment, status change and completion with activity and notifications', async () => {
    const { pm, member, other, project } = await setup();
    const t = await createTask(project, pm);
    await api().patch(`/api/tasks/${t.id}`).set(pm.auth).send({ assignee: member.id }).expect(200);
    expect(await Notification.countDocuments({ user: member.id, type: 'task.assigned' })).toBe(1);
    expect(await Activity.countDocuments({ task: t.id, type: 'task.assigned' })).toBe(1);

    const res = await api().patch(`/api/tasks/${t.id}`).set(other.auth).send({ status: 'done' }).expect(200);
    expect(res.body.data.completedAt).toBeTruthy();
    expect(await Activity.countDocuments({ task: t.id, type: 'task.completed' })).toBe(1);
    // Assignee and creator are notified; the actor is not.
    expect(await Notification.countDocuments({ user: member.id, type: 'task.updated' })).toBe(1);
    expect(await Notification.countDocuments({ user: pm.id, type: 'task.updated' })).toBe(1);
    expect(await Notification.countDocuments({ user: other.id, type: 'task.updated' })).toBe(0);

    const reopened = await api().patch(`/api/tasks/${t.id}`).set(pm.auth).send({ status: 'todo' }).expect(200);
    expect(reopened.body.data.completedAt).toBeNull();
  });

  it('rejects inconsistent dates against stored values', async () => {
    const { pm, project } = await setup();
    const t = await createTask(project, pm, { dueDate: '2030-01-10' });
    const res = await api().patch(`/api/tasks/${t.id}`).set(pm.auth).send({ startDate: '2030-02-01' }).expect(400);
    expect(res.body.error.details[0].path).toBe('dueDate');
  });

  it('deletes a task together with its comments and notifications', async () => {
    const { pm, member, project } = await setup();
    const t = await createTask(project, pm, { assignee: member.id });
    await api().post(`/api/tasks/${t.id}/comments`).set(member.auth).send({ body: 'Question' }).expect(201);
    await api().delete(`/api/tasks/${t.id}`).set(pm.auth).expect(200);
    expect(await Task.countDocuments({ _id: t.id })).toBe(0);
    expect(await Comment.countDocuments({ task: t.id })).toBe(0);
    expect(await Notification.countDocuments({ task: t.id })).toBe(0);
    await api().get(`/api/tasks/${t.id}`).set(pm.auth).expect(404);
  });
});

describe('kanban move', () => {
  it('moves tasks between columns and reorders them; order persists', async () => {
    const { pm, member, project } = await setup();
    const a = await createTask(project, pm, { title: 'Alpha' });
    const b = await createTask(project, pm, { title: 'Bravo' });
    const c = await createTask(project, pm, { title: 'Charlie' });
    const board = async () => {
      const res = await api().get(`/api/projects/${project}/tasks?sort=position&limit=500`).set(pm.auth).expect(200);
      const cols: Record<string, string[]> = {};
      for (const t of res.body.data) (cols[t.status] ??= []).push(t.title);
      return cols;
    };
    expect(await board()).toEqual({ todo: ['Alpha', 'Bravo', 'Charlie'] });

    // Member drags C to the top of the To Do column.
    await api().patch(`/api/tasks/${c.id}/move`).set(member.auth).send({ status: 'todo', prevTaskId: null, nextTaskId: a.id }).expect(200);
    expect(await board()).toEqual({ todo: ['Charlie', 'Alpha', 'Bravo'] });

    // Drag A into In Progress (empty column).
    const moved = await api()
      .patch(`/api/tasks/${a.id}/move`)
      .set(member.auth)
      .send({ status: 'in_progress', prevTaskId: null, nextTaskId: null })
      .expect(200);
    expect(moved.body.data.status).toBe('in_progress');
    expect(await board()).toEqual({ todo: ['Charlie', 'Bravo'], in_progress: ['Alpha'] });

    // Drag B between nothing and A in In Progress (to the bottom).
    await api()
      .patch(`/api/tasks/${b.id}/move`)
      .set(pm.auth)
      .send({ status: 'in_progress', prevTaskId: a.id, nextTaskId: null })
      .expect(200);
    // And C between A and B.
    await api()
      .patch(`/api/tasks/${c.id}/move`)
      .set(pm.auth)
      .send({ status: 'in_progress', prevTaskId: a.id, nextTaskId: b.id })
      .expect(200);
    expect(await board()).toEqual({ in_progress: ['Alpha', 'Charlie', 'Bravo'] });

    expect(await Activity.countDocuments({ task: a.id, type: 'task.status_changed' })).toBe(1);
    await api().patch(`/api/tasks/${a.id}/move`).set(pm.auth).send({ status: 'blocked' }).expect(400);
  });

  it('rebalances a column when positions become too close', async () => {
    const { pm, project } = await setup();
    const a = await createTask(project, pm, { title: 'Alpha' });
    const b = await createTask(project, pm, { title: 'Bravo' });
    await Task.updateOne({ _id: a.id }, { position: 1 });
    await Task.updateOne({ _id: b.id }, { position: 1 + 1e-9 });
    const c = await createTask(project, pm, { title: 'Charlie' });
    await api().patch(`/api/tasks/${c.id}/move`).set(pm.auth).send({ status: 'todo', prevTaskId: a.id, nextTaskId: b.id }).expect(200);
    const res = await api().get(`/api/projects/${project}/tasks?sort=position`).set(pm.auth).expect(200);
    expect(titlesOf(res)).toEqual(['Alpha', 'Charlie', 'Bravo']);
  });
});

describe('task search, filters, sorting and pagination', () => {
  async function seedTasks() {
    const ctx = await setup();
    const { pm, member, project } = ctx;
    const mk = (body: Record<string, unknown>) => createTask(project, pm, body);
    await mk({ title: 'Login page', priority: 'high', assignee: member.id, labels: ['frontend'], dueDate: '2020-01-01' });
    await mk({ title: 'Signup API', priority: 'urgent', labels: ['backend'], dueDate: '2099-06-01' });
    await mk({ title: 'Login rate limiting', priority: 'low', assignee: member.id, labels: ['backend', 'security'] });
    await mk({ title: 'Docs', priority: 'medium', status: 'done', labels: ['docs'], dueDate: '2020-02-01' });
    return ctx;
  }

  it('combines search with filters and supports reset to defaults', async () => {
    const { pm, member, project } = await seedTasks();
    const q = (qs: string) => api().get(`/api/projects/${project}/tasks?${qs}`).set(pm.auth).expect(200);

    expect(titlesOf(await q('q=login&sort=priority'))).toEqual(['Login page', 'Login rate limiting']);
    expect(titlesOf(await q('q=login&labels=backend'))).toEqual(['Login rate limiting']);
    expect(titlesOf(await q(`assignee=${member.id}&priority=high,low&sort=priority`))).toEqual(['Login page', 'Login rate limiting']);
    expect(titlesOf(await q('assignee=unassigned&status=todo'))).toEqual(['Signup API']);
    expect(titlesOf(await q('labels=backend,security'))).toEqual(['Login rate limiting']);
    expect(titlesOf(await q('due=overdue'))).toEqual(['Login page']);
    expect(titlesOf(await q('due=none'))).toEqual(['Login rate limiting']);
    expect(titlesOf(await q('dueFrom=2020-01-01&dueTo=2020-12-31&sort=dueDate'))).toEqual(['Login page', 'Docs']);
    expect((await q('')).body.meta.total).toBe(4);

    const mine = await api().get(`/api/projects/${project}/tasks?assignee=me`).set(member.auth).expect(200);
    expect(mine.body.data).toHaveLength(2);
    // Regex metacharacters are escaped, not interpreted.
    expect((await q('q=.*')).body.data).toHaveLength(0);
  });

  it('sorts by priority and due date (no due date last) and paginates correctly', async () => {
    const { pm, project } = await seedTasks();
    const q = (qs: string) => api().get(`/api/projects/${project}/tasks?${qs}`).set(pm.auth).expect(200);
    expect(titlesOf(await q('sort=priority'))).toEqual(['Signup API', 'Login page', 'Docs', 'Login rate limiting']);
    expect(titlesOf(await q('sort=dueDate'))).toEqual(['Login page', 'Docs', 'Signup API', 'Login rate limiting']);
    const p1 = await q('sort=priority&limit=3&page=1');
    const p2 = await q('sort=priority&limit=3&page=2');
    expect(p1.body.meta).toMatchObject({ total: 4, totalPages: 2, page: 1 });
    expect([...titlesOf(p1), ...titlesOf(p2)]).toEqual(['Signup API', 'Login page', 'Docs', 'Login rate limiting']);
  });

  it('validates query parameters', async () => {
    const { pm, project } = await setup();
    for (const qs of [
      'status=blocked',
      'priority=extreme',
      'sort=random',
      'page=0',
      'limit=501',
      'assignee=nobody',
      'dueFrom=yesterday',
      'due=soon',
    ]) {
      const res = await api().get(`/api/projects/${project}/tasks?${qs}`).set(pm.auth);
      expect(res.status, qs).toBe(400);
    }
  });

  it('lists my tasks across visible projects in a workspace', async () => {
    const { pm, member, ws } = await seedTasks();
    const hidden = await createProject(ws, pm);
    await createTask(hidden, pm, { assignee: pm.id, title: 'PM only' });
    const res = await api().get(`/api/tasks/mine?workspaceId=${ws}&status=todo`).set(member.auth).expect(200);
    expect(titlesOf(res).sort()).toEqual(['Login page', 'Login rate limiting']);
    expect(res.body.data[0].project.name).toBeTypeOf('string');
  });
});
