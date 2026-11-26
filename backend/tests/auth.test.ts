import { describe, expect, it } from 'vitest';
import { User } from '../src/models/index.js';
import { api, createUser, PASSWORD, useTestDatabase } from './helpers.js';

useTestDatabase();

const cookieFrom = (res: { headers: Record<string, unknown> }) =>
  ((res.headers['set-cookie'] as string[] | undefined) ?? []).find((c) => c.startsWith('planora_rt='));

describe('auth', () => {
  it('registers a user, hashes the password and never returns it', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Ada Lovelace', email: 'ADA@Example.com', password: 'secret123' })
      .expect(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('ada@example.com');
    expect(res.body.data.user.role).toBe('member');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.accessToken).toBeTypeOf('string');
    const cookie = cookieFrom(res);
    expect(cookie).toMatch(/HttpOnly/);
    const stored = await User.findOne({ email: 'ada@example.com' }).select('+passwordHash').lean();
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(stored?.passwordHash).not.toContain('secret123');
  });

  it('rejects duplicate emails and invalid input with field details', async () => {
    await api().post('/api/auth/register').send({ name: 'Ada', email: 'a@b.co', password: 'secret123' }).expect(201);
    const dup = await api().post('/api/auth/register').send({ name: 'Ada', email: 'a@b.co', password: 'secret123' }).expect(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    const bad = await api().post('/api/auth/register').send({ name: 'A', email: 'nope', password: 'short' }).expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    const paths = bad.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('cannot self-assign a role on registration (mass assignment)', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Eve', email: 'eve@x.io', password: 'secret123', role: 'admin' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await User.countDocuments({ email: 'eve@x.io' })).toBe(0);
  });

  it('logs in with valid credentials and rejects invalid ones with a generic message', async () => {
    const u = await createUser();
    await api().post('/api/auth/login').send({ email: u.email, password: PASSWORD }).expect(200);
    const wrong = await api().post('/api/auth/login').send({ email: u.email, password: 'wrong-password1' }).expect(401);
    const missing = await api().post('/api/auth/login').send({ email: 'missing@x.io', password: 'wrong-password1' }).expect(401);
    expect(wrong.body.error.message).toBe(missing.body.error.message);
  });

  it('protects routes and rejects tampered tokens', async () => {
    await api().get('/api/auth/me').expect(401);
    await api().get('/api/auth/me').set('Authorization', 'Bearer not-a-token').expect(401);
    const u = await createUser();
    const res = await api().get('/api/auth/me').set(u.auth).expect(200);
    expect(res.body.data.email).toBe(u.email);
  });

  it('refreshes the session from the httpOnly cookie and logs out', async () => {
    const u = await createUser();
    const login = await api().post('/api/auth/login').send({ email: u.email, password: PASSWORD }).expect(200);
    const cookie = cookieFrom(login)!.split(';')[0]!;
    const refreshed = await api().post('/api/auth/refresh').set('Cookie', cookie).expect(200);
    expect(refreshed.body.data.accessToken).toBeTypeOf('string');
    await api().post('/api/auth/refresh').expect(401);
    const out = await api().post('/api/auth/logout').set('Cookie', cookie).expect(200);
    expect(cookieFrom(out)).toMatch(/planora_rt=;/);
  });

  it('updates the profile but refuses privileged fields', async () => {
    const u = await createUser();
    const res = await api().patch('/api/auth/me').set(u.auth).send({ name: 'New Name', jobTitle: 'Engineer' }).expect(200);
    expect(res.body.data.name).toBe('New Name');
    await api().patch('/api/auth/me').set(u.auth).send({ role: 'admin' }).expect(400);
    await api().patch('/api/auth/me').set(u.auth).send({ isActive: false }).expect(400);
    expect((await User.findById(u.id))?.role).toBe('member');
  });

  it('changes the password and invalidates existing sessions', async () => {
    const u = await createUser();
    await api().patch('/api/auth/me/password').set(u.auth).send({ currentPassword: 'wrong-pass1', newPassword: 'NewPass123' }).expect(400);
    const res = await api()
      .patch('/api/auth/me/password')
      .set(u.auth)
      .send({ currentPassword: PASSWORD, newPassword: 'NewPass123' })
      .expect(200);
    // Old token is now rejected; the new one works.
    await api().get('/api/auth/me').set(u.auth).expect(401);
    await api().get('/api/auth/me').set('Authorization', `Bearer ${res.body.data.accessToken}`).expect(200);
    await api().post('/api/auth/login').send({ email: u.email, password: 'NewPass123' }).expect(200);
  });

  it('blocks disabled accounts even with a valid token', async () => {
    const u = await createUser();
    await User.updateOne({ _id: u.id }, { isActive: false });
    const res = await api().get('/api/auth/me').set(u.auth).expect(403);
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED');
    await api().post('/api/auth/login').send({ email: u.email, password: PASSWORD }).expect(403);
  });

  it('exposes a real health endpoint', async () => {
    const res = await api().get('/api/health').expect(200);
    expect(res.body.data).toMatchObject({ status: 'ok', database: 'connected' });
  });
});
