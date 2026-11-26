import { describe, expect, it } from 'vitest';
import { Activity, Notification, Task } from '../src/models/index.js';
import { checkUpcomingDeadlines } from '../src/services/deadline.service.js';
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
  const task = await createTask(project, pm, { assignee: member.id });
  return { pm, member, other, ws, project, task };
}

describe('comments', () => {
  it('adds comments with author info; counts, activity and notifications follow', async () => {
    const { pm, member, task } = await setup();
    await api().post(`/api/tasks/${task.id}/comments`).set(member.auth).send({ body: '   ' }).expect(400);
    const res = await api().post(`/api/tasks/${task.id}/comments`).set(member.auth).send({ body: 'Started on this' }).expect(201);
    expect(res.body.data.author).toMatchObject({ id: member.id, name: member.name });
    expect(res.body.data.createdAt).toBeTruthy();
    expect((await Task.findById(task.id))?.commentCount).toBe(1);
    expect(await Activity.countDocuments({ task: task.id, type: 'comment.added' })).toBe(1);
    expect(await Notification.countDocuments({ user: pm.id, type: 'comment.added' })).toBe(1);
    expect(await Notification.countDocuments({ user: member.id, type: 'comment.added' })).toBe(0);

    const list = await api().get(`/api/tasks/${task.id}/comments`).set(pm.auth).expect(200);
    expect(list.body.data).toHaveLength(1);
  });

  it('only the author can edit; author or managers can delete', async () => {
    const { pm, member, other, task } = await setup();
    const c = (await api().post(`/api/tasks/${task.id}/comments`).set(member.auth).send({ body: 'Mine' }).expect(201)).body.data;
    await api().patch(`/api/comments/${c.id}`).set(other.auth).send({ body: 'Edited by other' }).expect(403);
    await api().patch(`/api/comments/${c.id}`).set(pm.auth).send({ body: 'Edited by pm' }).expect(403);
    const edited = await api().patch(`/api/comments/${c.id}`).set(member.auth).send({ body: 'Mine (edited)' }).expect(200);
    expect(edited.body.data.editedAt).toBeTruthy();
    await api().delete(`/api/comments/${c.id}`).set(other.auth).expect(403);
    await api().delete(`/api/comments/${c.id}`).set(member.auth).expect(200);
    expect((await Task.findById(task.id))?.commentCount).toBe(0);

    const c2 = (await api().post(`/api/tasks/${task.id}/comments`).set(other.auth).send({ body: 'Spam' }).expect(201)).body.data;
    await api().delete(`/api/comments/${c2.id}`).set(pm.auth).expect(200);
  });
});

describe('notifications', () => {
  it('lists, counts and marks notifications as read — only for their owner', async () => {
    const { pm, member, task } = await setup();
    await api().patch(`/api/tasks/${task.id}`).set(pm.auth).send({ title: 'Renamed task' }).expect(200);
    const list = await api().get('/api/notifications').set(member.auth).expect(200);
    // Newest first: title change, assignment, and "added to project" from project creation.
    expect(list.body.data.map((n: { type: string }) => n.type)).toEqual(['task.updated', 'task.assigned', 'member.joined']);
    expect(list.body.meta.unread).toBe(3);
    expect(list.body.data[0].actor.name).toBe(pm.name);

    const first = list.body.data[0].id;
    await api().patch(`/api/notifications/${first}/read`).set(pm.auth).expect(404);
    await api().patch(`/api/notifications/${first}/read`).set(member.auth).expect(200);
    expect((await api().get('/api/notifications/unread-count').set(member.auth)).body.data.unread).toBe(2);
    const unreadOnly = await api().get('/api/notifications?unread=true').set(member.auth).expect(200);
    expect(unreadOnly.body.data).toHaveLength(2);

    const all = await api().patch('/api/notifications/read-all').set(member.auth).expect(200);
    expect(all.body.data.updated).toBe(2);
    expect((await api().get('/api/notifications/unread-count').set(member.auth)).body.data.unread).toBe(0);
  });

  it('notifies assignees about approaching deadlines exactly once', async () => {
    const { pm, member, project } = await setup();
    const soon = new Date(Date.now() + 3 * 3_600_000).toISOString();
    const later = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const t = await createTask(project, pm, { assignee: member.id, dueDate: soon, title: 'Due shortly' });
    await createTask(project, pm, { assignee: member.id, dueDate: later, title: 'Due later' });
    await createTask(project, pm, { dueDate: soon, title: 'Unassigned' });

    expect(await checkUpcomingDeadlines()).toBe(1);
    expect(await checkUpcomingDeadlines()).toBe(0);
    const n = await Notification.findOne({ user: member.id, type: 'task.due_soon' }).lean();
    expect(n?.title).toBe('Due soon: Due shortly');

    // Moving the due date re-arms the reminder.
    await api()
      .patch(`/api/tasks/${t.id}`)
      .set(pm.auth)
      .send({ dueDate: new Date(Date.now() + 2 * 3_600_000).toISOString() })
      .expect(200);
    expect(await checkUpcomingDeadlines()).toBe(1);
  });
});

describe('dashboard', () => {
  it('returns real aggregated statistics scoped to visible projects', async () => {
    const { pm, member, ws, project, task } = await setup();
    const hidden = await createProject(ws, pm);
    await createTask(hidden, pm);
    await createTask(project, pm, { dueDate: '2020-01-01' });
    await api().patch(`/api/tasks/${task.id}`).set(member.auth).send({ status: 'done' }).expect(200);

    const asMember = await api().get(`/api/dashboard?workspaceId=${ws}`).set(member.auth).expect(200);
    expect(asMember.body.data.projects.total).toBe(1);
    expect(asMember.body.data.tasks).toMatchObject({ total: 2, completed: 1, overdue: 1, assignedToMe: 1 });
    expect(asMember.body.data.trend).toHaveLength(14);
    expect(asMember.body.data.trend.at(-1).completed).toBe(1);

    const asPm = await api().get(`/api/dashboard?workspaceId=${ws}`).set(pm.auth).expect(200);
    expect(asPm.body.data.projects.total).toBe(2);
    expect(asPm.body.data.tasks.total).toBe(3);
    expect(asPm.body.data.recentActivity.length).toBeGreaterThan(0);
  });
});
