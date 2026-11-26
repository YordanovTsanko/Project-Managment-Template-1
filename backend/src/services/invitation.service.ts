import { env } from '../config/env.js';
import { PUBLIC_USER_FIELDS, User, Workspace, WorkspaceInvitation } from '../models/index.js';
import type { InvitationDoc } from '../models/WorkspaceInvitation.js';
import { realtime } from '../sockets/realtime.js';
import type { AuthUser } from '../types/index.js';
import { AppError, conflict, gone, notFound } from '../utils/errors.js';
import { loadWorkspaceForUser, memberRole } from './access.service.js';
import { recordActivity } from './activity.service.js';
import { sendInvitationEmail } from './mail.service.js';
import { notify } from './notification.service.js';
import { createOpaqueToken, hashToken } from './token.service.js';
import { withTransaction } from './transaction.js';

const inviteLink = (token: string) => `${env.clientOrigins[0]}/invite/${token}`;
const isExpired = (inv: { expiresAt: Date }) => inv.expiresAt.getTime() <= Date.now();

export async function createInvitation(workspaceId: string, user: AuthUser, input: { email: string; role: 'manager' | 'member' }) {
  const { workspace } = await loadWorkspaceForUser(workspaceId, user, { manager: true });
  const existingUser = await User.findOne({ email: input.email }).select('_id name');
  if (existingUser && memberRole(workspace, String(existingUser._id))) throw conflict('This person is already a member of the workspace');

  const { token, hash } = createOpaqueToken();
  const expiresAt = new Date(Date.now() + env.INVITATION_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  const invitation = await withTransaction(async (session) => {
    // Re-inviting replaces the previous pending invitation (and invalidates its link).
    await WorkspaceInvitation.updateMany(
      { workspace: workspace._id, email: input.email, status: 'pending' },
      { $set: { status: 'revoked' } },
      { session },
    );
    const [created] = await WorkspaceInvitation.create(
      [{ workspace: workspace._id, email: input.email, role: input.role, tokenHash: hash, invitedBy: user._id, expiresAt }],
      { session },
    );
    return created!;
  });

  const link = inviteLink(token);
  const delivery = await sendInvitationEmail({ to: input.email, workspaceName: workspace.name, inviterName: user.name, link, expiresAt });

  if (existingUser) {
    await notify([existingUser._id], {
      type: 'workspace.invitation',
      title: `You were invited to ${workspace.name}`,
      message: `${user.name} invited you to join as ${input.role}.`,
      link: '/invitations',
      actor: user._id,
      workspace: workspace._id,
    });
  }
  await recordActivity({
    workspace: workspace._id,
    actor: user._id,
    type: 'member.invited',
    message: `invited ${input.email} as ${input.role}`,
    meta: { email: input.email, role: input.role },
  });

  return {
    invitation: invitation.toJSON(),
    delivery,
    // Development-only: lets you open the link locally without SMTP. Never returned in production.
    ...(!delivery.delivered && !env.isProd ? { devInviteUrl: link } : {}),
  };
}

export async function listInvitations(workspaceId: string, user: AuthUser) {
  const { workspace } = await loadWorkspaceForUser(workspaceId, user, { manager: true });
  const invitations = await WorkspaceInvitation.find({ workspace: workspace._id, status: 'pending' })
    .populate({ path: 'invitedBy', select: PUBLIC_USER_FIELDS })
    .sort({ createdAt: -1 });
  return invitations.map((i) => ({ ...i.toJSON(), expired: isExpired(i) }));
}

export async function revokeInvitation(workspaceId: string, invitationId: string, user: AuthUser) {
  const { workspace } = await loadWorkspaceForUser(workspaceId, user, { manager: true });
  const inv = await WorkspaceInvitation.findOneAndUpdate(
    { _id: invitationId, workspace: workspace._id, status: 'pending' },
    { $set: { status: 'revoked' } },
    { returnDocument: 'after' },
  );
  if (!inv) throw notFound('Invitation');
  return { id: String(inv._id) };
}

async function findByToken(token: string) {
  const inv = await WorkspaceInvitation.findOne({ tokenHash: hashToken(token) })
    .populate({ path: 'workspace', select: 'name description color logo members' })
    .populate({ path: 'invitedBy', select: 'name avatar' });
  if (!inv || !inv.workspace) throw notFound('Invitation');
  return inv;
}

/** Public preview so the invite page can show context before the user signs in. */
export async function previewInvitation(token: string) {
  const inv = await findByToken(token);
  const ws = inv.workspace as unknown as { _id: unknown; name: string; description: string; color: string; logo?: { url?: string } };
  return {
    email: inv.email,
    role: inv.role,
    status: inv.status,
    expired: isExpired(inv),
    expiresAt: inv.expiresAt,
    workspace: {
      id: String(ws._id),
      name: ws.name,
      description: ws.description,
      color: ws.color,
      logo: ws.logo?.url ? { url: ws.logo.url } : null,
    },
    invitedBy: inv.invitedBy,
  };
}

async function accept(inv: InvitationDoc, user: AuthUser) {
  if (inv.status === 'revoked') throw gone('This invitation has been revoked');
  if (inv.status === 'accepted') throw gone('This invitation has already been used');
  if (isExpired(inv)) throw gone('This invitation has expired. Ask a workspace manager to send a new one.');
  if (inv.email !== user.email.toLowerCase()) {
    throw new AppError(403, 'EMAIL_MISMATCH', `This invitation was sent to ${inv.email}. Sign in with that email address to accept it.`);
  }
  const workspaceId = (inv.workspace as unknown as { _id: unknown })._id ?? inv.workspace;
  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) throw notFound('Workspace');

  const alreadyMember = Boolean(memberRole(workspace, user.id));
  await withTransaction(async (session) => {
    if (!alreadyMember) {
      await Workspace.updateOne(
        { _id: workspace._id, 'members.user': { $ne: user._id } },
        { $push: { members: { user: user._id, role: inv.role, joinedAt: new Date() } } },
        { session },
      );
    }
    await WorkspaceInvitation.updateOne(
      { _id: inv._id, status: 'pending' },
      { $set: { status: 'accepted', acceptedBy: user._id, acceptedAt: new Date() } },
      { session },
    );
  });

  if (!alreadyMember) {
    await recordActivity({
      workspace: workspace._id,
      actor: user._id,
      type: 'member.joined',
      message: `joined the workspace as ${inv.role}`,
      meta: { role: inv.role },
    });
    const managers = workspace.members.filter((m) => m.role === 'owner' || m.role === 'manager').map((m) => m.user);
    await notify(managers, {
      type: 'member.joined',
      title: `${user.name} joined ${workspace.name}`,
      message: `Accepted an invitation as ${inv.role}.`,
      link: `/w/${workspace._id}/team`,
      actor: user._id,
      workspace: workspace._id,
    });
    realtime.toWorkspace(workspace._id, 'members:changed', { workspaceId: String(workspace._id) });
  }
  return { workspaceId: String(workspace._id), role: inv.role, alreadyMember };
}

export async function acceptByToken(token: string, user: AuthUser) {
  return accept(await findByToken(token), user);
}

export async function acceptById(invitationId: string, user: AuthUser) {
  const inv = await WorkspaceInvitation.findById(invitationId);
  if (!inv || inv.email !== user.email.toLowerCase()) throw notFound('Invitation');
  return accept(inv, user);
}

export async function declineById(invitationId: string, user: AuthUser) {
  const inv = await WorkspaceInvitation.findOneAndUpdate(
    { _id: invitationId, email: user.email.toLowerCase(), status: 'pending' },
    { $set: { status: 'revoked' } },
  );
  if (!inv) throw notFound('Invitation');
  return { id: invitationId };
}

export async function myInvitations(user: AuthUser) {
  const invitations = await WorkspaceInvitation.find({ email: user.email.toLowerCase(), status: 'pending', expiresAt: { $gt: new Date() } })
    .populate({ path: 'workspace', select: 'name color logo description' })
    .populate({ path: 'invitedBy', select: 'name avatar' })
    .sort({ createdAt: -1 });
  return invitations.filter((i) => i.workspace).map((i) => i.toJSON());
}
