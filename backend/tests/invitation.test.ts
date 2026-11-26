import { describe, expect, it } from 'vitest';
import { Notification, WorkspaceInvitation } from '../src/models/index.js';
import { api, createUser, createWorkspace, useTestDatabase } from './helpers.js';

useTestDatabase();

const tokenFrom = (url: string) => url.split('/invite/')[1]!;

describe('invitations', () => {
  it('creates a secure invitation, is honest about email delivery, and stores only a token hash', async () => {
    const pm = await createUser('project_manager');
    const ws = await createWorkspace(pm);
    const res = await api()
      .post(`/api/workspaces/${ws}/invitations`)
      .set(pm.auth)
      .send({ email: 'New@Person.dev', role: 'member' })
      .expect(201);
    expect(res.body.data.delivery).toEqual({ delivered: false, reason: 'smtp_not_configured' });
    expect(res.body.data.devInviteUrl).toMatch(/^http:\/\/localhost:5173\/invite\/[A-Za-z0-9_-]{40,}$/);
    expect(res.body.data.invitation.tokenHash).toBeUndefined();
    const stored = await WorkspaceInvitation.findOne({ email: 'new@person.dev' }).select('+tokenHash').lean();
    expect(stored?.tokenHash).toHaveLength(64);
    expect(stored?.tokenHash).not.toBe(tokenFrom(res.body.data.devInviteUrl));
    expect(stored!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000);
  });

  it('only managers can invite; members cannot list invitations', async () => {
    const pm = await createUser('project_manager');
    const member = await createUser();
    const ws = await createWorkspace(pm, [[member, 'member']]);
    await api().post(`/api/workspaces/${ws}/invitations`).set(member.auth).send({ email: 'x@y.dev' }).expect(403);
    await api().get(`/api/workspaces/${ws}/invitations`).set(member.auth).expect(403);
    await api().post(`/api/workspaces/${ws}/invitations`).set(pm.auth).send({ email: 'not-an-email' }).expect(400);
    await api().post(`/api/workspaces/${ws}/invitations`).set(pm.auth).send({ email: member.email }).expect(409);
  });

  it('full flow: preview → wrong account rejected → invitee accepts → joins, managers notified', async () => {
    const pm = await createUser('project_manager');
    const invitee = await createUser('member', { email: 'invitee@test.dev', name: 'Invited Ian' });
    const stranger = await createUser();
    const ws = await createWorkspace(pm);
    const res = await api()
      .post(`/api/workspaces/${ws}/invitations`)
      .set(pm.auth)
      .send({ email: 'invitee@test.dev', role: 'manager' })
      .expect(201);
    const token = tokenFrom(res.body.data.devInviteUrl);

    // An existing user gets an in-app notification about the invitation.
    expect(await Notification.countDocuments({ user: invitee.id, type: 'workspace.invitation' })).toBe(1);

    const preview = await api().get(`/api/invitations/token/${token}`).expect(200);
    expect(preview.body.data).toMatchObject({ email: 'invitee@test.dev', role: 'manager', status: 'pending', expired: false });

    const mismatch = await api().post(`/api/invitations/token/${token}/accept`).set(stranger.auth).expect(403);
    expect(mismatch.body.error.code).toBe('EMAIL_MISMATCH');
    await api().post(`/api/invitations/token/${token}/accept`).expect(401);

    const accepted = await api().post(`/api/invitations/token/${token}/accept`).set(invitee.auth).expect(200);
    expect(accepted.body.data).toMatchObject({ workspaceId: ws, role: 'manager', alreadyMember: false });

    const wsRes = await api().get(`/api/workspaces/${ws}`).set(invitee.auth).expect(200);
    expect(wsRes.body.data.myRole).toBe('manager');
    expect(await Notification.countDocuments({ user: pm.id, type: 'member.joined' })).toBe(1);

    // Single use.
    await api().post(`/api/invitations/token/${token}/accept`).set(invitee.auth).expect(410);
  });

  it('rejects expired and revoked invitations; re-inviting invalidates the old link', async () => {
    const pm = await createUser('project_manager');
    const invitee = await createUser('member', { email: 'late@test.dev' });
    const ws = await createWorkspace(pm);
    const first = await api().post(`/api/workspaces/${ws}/invitations`).set(pm.auth).send({ email: 'late@test.dev' }).expect(201);
    const second = await api().post(`/api/workspaces/${ws}/invitations`).set(pm.auth).send({ email: 'late@test.dev' }).expect(201);
    await api()
      .post(`/api/invitations/token/${tokenFrom(first.body.data.devInviteUrl)}/accept`)
      .set(invitee.auth)
      .expect(410);

    await WorkspaceInvitation.updateOne({ _id: second.body.data.invitation.id }, { expiresAt: new Date(Date.now() - 1000) });
    const expired = await api()
      .post(`/api/invitations/token/${tokenFrom(second.body.data.devInviteUrl)}/accept`)
      .set(invitee.auth)
      .expect(410);
    expect(expired.body.error.message).toMatch(/expired/);

    const third = await api().post(`/api/workspaces/${ws}/invitations`).set(pm.auth).send({ email: 'late@test.dev' }).expect(201);
    await api().delete(`/api/workspaces/${ws}/invitations/${third.body.data.invitation.id}`).set(pm.auth).expect(200);
    await api()
      .post(`/api/invitations/token/${tokenFrom(third.body.data.devInviteUrl)}/accept`)
      .set(invitee.auth)
      .expect(410);
    await api().get('/api/invitations/token/not-a-real-token-but-long-enough').expect(404);
  });

  it('lets a signed-in user see and accept their invitations in-app', async () => {
    const pm = await createUser('project_manager');
    const invitee = await createUser('member', { email: 'inapp@test.dev' });
    const ws = await createWorkspace(pm);
    await api().post(`/api/workspaces/${ws}/invitations`).set(pm.auth).send({ email: 'inapp@test.dev' }).expect(201);
    const mine = await api().get('/api/invitations').set(invitee.auth).expect(200);
    expect(mine.body.data).toHaveLength(1);
    await api().post(`/api/invitations/${mine.body.data[0].id}/accept`).set(pm.auth).expect(404);
    await api().post(`/api/invitations/${mine.body.data[0].id}/accept`).set(invitee.auth).expect(200);
    expect((await api().get('/api/invitations').set(invitee.auth)).body.data).toHaveLength(0);
  });
});
