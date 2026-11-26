import { describe, expect, it } from 'vitest';
import { api, createProject, createUser, createWorkspace, PASSWORD, useTestDatabase } from './helpers.js';

useTestDatabase();

describe('admin', () => {
  it('is restricted to platform admins (role verified server-side)', async () => {
    const pm = await createUser('project_manager');
    const member = await createUser();
    for (const u of [pm, member]) {
      await api().get('/api/admin/stats').set(u.auth).expect(403);
      await api().get('/api/admin/users').set(u.auth).expect(403);
      await api().patch('/api/admin/settings').set(u.auth).send({ allowRegistration: false }).expect(403);
    }
  });

  it('views users, workspaces, projects and real statistics', async () => {
    const admin = await createUser('admin');
    const pm = await createUser('project_manager', { name: 'Paula PM' });
    const ws = await createWorkspace(pm);
    await createProject(ws, pm);
    const stats = await api().get('/api/admin/stats').set(admin.auth).expect(200);
    expect(stats.body.data).toMatchObject({ workspaces: 1, projects: { active: 1, archived: 0 }, users: { total: 2, active: 2 } });
    const users = await api().get('/api/admin/users?q=paula').set(admin.auth).expect(200);
    expect(users.body.data).toHaveLength(1);
    expect(users.body.data[0]).toMatchObject({ name: 'Paula PM', workspaceCount: 1 });
    expect(users.body.data[0].passwordHash).toBeUndefined();
    const wss = await api().get('/api/admin/workspaces').set(admin.auth).expect(200);
    expect(wss.body.data[0]).toMatchObject({ memberCount: 1, projectCount: 1 });
    const projects = await api().get('/api/admin/projects').set(admin.auth).expect(200);
    expect(projects.body.data).toHaveLength(1);
  });

  it('changes roles and disables/activates accounts (revoking sessions)', async () => {
    const admin = await createUser('admin');
    const user = await createUser();
    await api().patch(`/api/admin/users/${admin.id}`).set(admin.auth).send({ isActive: false }).expect(400);
    await api().patch(`/api/admin/users/${user.id}`).set(admin.auth).send({ role: 'project_manager' }).expect(200);
    await api().patch(`/api/admin/users/${user.id}`).set(admin.auth).send({ role: 'superuser' }).expect(400);
    await api().patch(`/api/admin/users/${user.id}`).set(admin.auth).send({ isActive: false }).expect(200);
    await api().get('/api/auth/me').set(user.auth).expect(401);
    await api().post('/api/auth/login').send({ email: user.email, password: PASSWORD }).expect(403);
    await api().patch(`/api/admin/users/${user.id}`).set(admin.auth).send({ isActive: true }).expect(200);
    const login = await api().post('/api/auth/login').send({ email: user.email, password: PASSWORD }).expect(200);
    expect(login.body.data.user.role).toBe('project_manager');
  });

  it('manages platform settings such as registration', async () => {
    const admin = await createUser('admin');
    const res = await api()
      .patch('/api/admin/settings')
      .set(admin.auth)
      .send({ allowRegistration: false, announcement: 'Maintenance at 22:00' })
      .expect(200);
    expect(res.body.data).toMatchObject({ allowRegistration: false, announcement: 'Maintenance at 22:00' });
    const reg = await api().post('/api/auth/register').send({ name: 'Late Comer', email: 'late@x.io', password: 'secret123' }).expect(403);
    expect(reg.body.error.code).toBe('REGISTRATION_DISABLED');
    expect((await api().get('/api/config')).body.data.announcement).toBe('Maintenance at 22:00');
    await api()
      .patch('/api/admin/settings')
      .set(admin.auth)
      .send({ defaultUserRole: 'project_manager', allowRegistration: true })
      .expect(200);
    const ok = await api().post('/api/auth/register').send({ name: 'Early Bird', email: 'early@x.io', password: 'secret123' }).expect(201);
    expect(ok.body.data.user.role).toBe('project_manager');
  });
});
