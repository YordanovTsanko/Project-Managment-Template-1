import { Types } from 'mongoose';
import {
  Activity,
  Comment,
  Notification,
  Project,
  PUBLIC_USER_FIELDS,
  Task,
  User,
  Workspace,
  WorkspaceInvitation,
} from '../models/index.js';
import { realtime, rooms } from '../sockets/realtime.js';
import type { AuthUser, WorkspaceRole } from '../types/index.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { escapeRegex, pageMeta } from '../utils/http.js';
import { isManagerRole, loadWorkspaceForUser, memberRole, visibleProjectIds } from './access.service.js';
import { recordActivity } from './activity.service.js';
import { removeFiles, requireStorage } from './storage.service.js';
import { withTransaction } from './transaction.js';

export async function listMyWorkspaces(user: AuthUser) {
  const workspaces = await Workspace.find({ 'members.user': user._id }).sort({ name: 1 });
  const ids = workspaces.map((w) => w._id);
  const projectCounts = await Project.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { workspace: { $in: ids }, archived: false } },
    { $group: { _id: '$workspace', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(projectCounts.map((p) => [String(p._id), p.count]));
  return workspaces.map((w) => ({
    ...w.toJSON(),
    members: undefined,
    memberCount: w.members.length,
    projectCount: countMap.get(String(w._id)) ?? 0,
    myRole: memberRole(w, user.id),
  }));
}

export async function createWorkspace(user: AuthUser, input: { name: string; description?: string; color?: string }) {
  const workspace = await Workspace.create({
    ...input,
    owner: user._id,
    members: [{ user: user._id, role: 'owner', joinedAt: new Date() }],
  });
  await recordActivity({
    workspace: workspace._id,
    actor: user._id,
    type: 'workspace.created',
    message: `created the workspace "${workspace.name}"`,
  });
  return { ...workspace.toJSON(), members: undefined, memberCount: 1, projectCount: 0, myRole: 'owner' as WorkspaceRole };
}

export async function getWorkspace(workspaceId: string, user: AuthUser) {
  const { workspace, role } = await loadWorkspaceForUser(workspaceId, user);
  await workspace.populate({ path: 'owner', select: PUBLIC_USER_FIELDS });
  const projectCount = await Project.countDocuments({ workspace: workspace._id, archived: false });
  return { ...workspace.toJSON(), members: undefined, memberCount: workspace.members.length, projectCount, myRole: role };
}

export async function updateWorkspace(workspaceId: string, user: AuthUser, input: { name?: string; description?: string; color?: string }) {
  const { workspace, role } = await loadWorkspaceForUser(workspaceId, user, { manager: true });
  workspace.set(input);
  await workspace.save();
  await recordActivity({ workspace: workspace._id, actor: user._id, type: 'workspace.updated', message: 'updated workspace settings' });
  realtime.toWorkspace(workspace._id, 'workspace:updated', { workspaceId: String(workspace._id) });
  return { ...workspace.toJSON(), members: undefined, memberCount: workspace.members.length, myRole: role };
}

/** Deletes a workspace and everything inside it — children first, inside a transaction when available. */
export async function deleteWorkspace(workspaceId: string, user: AuthUser) {
  const { workspace } = await loadWorkspaceForUser(workspaceId, user, { owner: true });
  const wsId = workspace._id;
  const memberIds = workspace.members.map((m) => m.user);

  const files: Array<{ publicId?: string | null; resourceType?: string | null }> = [];
  const tasks = await Task.find({ workspace: wsId }).select('attachments').lean();
  tasks.forEach((t) => t.attachments.forEach((a) => files.push(a)));
  const projects = await Project.find({ workspace: wsId }).select('coverImage').lean();
  projects.forEach((p) => p.coverImage?.publicId && files.push({ publicId: p.coverImage.publicId, resourceType: 'image' }));
  if (workspace.logo?.publicId) files.push({ publicId: workspace.logo.publicId, resourceType: 'image' });

  await withTransaction(async (session) => {
    const filter = { workspace: wsId };
    await Comment.deleteMany(filter, { session });
    await Task.deleteMany(filter, { session });
    await Activity.deleteMany(filter, { session });
    await Notification.deleteMany(filter, { session });
    await WorkspaceInvitation.deleteMany(filter, { session });
    await Project.deleteMany(filter, { session });
    await Workspace.deleteOne({ _id: wsId }, { session });
  });

  await removeFiles(files);
  for (const id of memberIds) realtime.toUser(id, 'workspace:deleted', { workspaceId: String(wsId) });
  realtime.server?.in(rooms.workspace(wsId)).socketsLeave(rooms.workspace(wsId));
  return { id: String(wsId) };
}

export async function setWorkspaceLogo(workspaceId: string, user: AuthUser, file: Express.Multer.File) {
  const storage = requireStorage();
  const { workspace } = await loadWorkspaceForUser(workspaceId, user, { manager: true });
  const stored = await storage.upload(file.buffer, { folder: 'workspace-logos', resourceType: 'image', filename: file.originalname });
  const old = workspace.logo?.publicId;
  workspace.logo = { url: stored.url, publicId: stored.publicId };
  await workspace.save();
  if (old) await removeFiles([{ publicId: old, resourceType: 'image' }]);
  realtime.toWorkspace(workspace._id, 'workspace:updated', { workspaceId: String(workspace._id) });
  return workspace.toJSON();
}

export async function removeWorkspaceLogo(workspaceId: string, user: AuthUser) {
  const { workspace } = await loadWorkspaceForUser(workspaceId, user, { manager: true });
  const old = workspace.logo?.publicId;
  workspace.set('logo', undefined);
  await workspace.save();
  if (old) await removeFiles([{ publicId: old, resourceType: 'image' }]);
  return workspace.toJSON();
}

// ---------------------------------------------------------------- members

export async function listMembers(
  workspaceId: string,
  user: AuthUser,
  query: { q?: string; role?: WorkspaceRole; page: number; limit: number },
) {
  const { workspace } = await loadWorkspaceForUser(workspaceId, user);
  const roleById = new Map(workspace.members.map((m) => [String(m.user), { role: m.role, joinedAt: m.joinedAt }]));
  let ids = workspace.members.map((m) => m.user);
  if (query.role) ids = workspace.members.filter((m) => m.role === query.role).map((m) => m.user);

  const filter: Record<string, unknown> = { _id: { $in: ids } };
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { jobTitle: rx }];
  }
  const [users, total] = await Promise.all([
    User.find(filter)
      .select(PUBLIC_USER_FIELDS)
      .sort({ name: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit),
    User.countDocuments(filter),
  ]);

  const openCounts = await Task.aggregate<{ _id: Types.ObjectId; open: number; done: number }>([
    { $match: { workspace: workspace._id, assignee: { $in: users.map((u) => u._id) } } },
    {
      $group: {
        _id: '$assignee',
        open: { $sum: { $cond: [{ $ne: ['$status', 'done'] }, 1, 0] } },
        done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
      },
    },
  ]);
  const counts = new Map(openCounts.map((c) => [String(c._id), c]));

  const items = users.map((u) => ({
    user: u.toJSON(),
    role: roleById.get(String(u._id))?.role,
    joinedAt: roleById.get(String(u._id))?.joinedAt,
    openTasks: counts.get(String(u._id))?.open ?? 0,
    completedTasks: counts.get(String(u._id))?.done ?? 0,
  }));
  return { items, meta: pageMeta(query.page, query.limit, total) };
}

export async function getMemberProfile(workspaceId: string, memberId: string, user: AuthUser) {
  const { workspace, role } = await loadWorkspaceForUser(workspaceId, user);
  const membership = workspace.members.find((m) => String(m.user) === memberId);
  if (!membership) throw notFound('Member');
  const member = await User.findById(memberId).select(`${PUBLIC_USER_FIELDS} bio createdAt`);
  if (!member) throw notFound('Member');
  // Only show tasks from projects the *viewer* is allowed to see.
  const projectIds = await visibleProjectIds(workspace._id, role, user.id);
  const tasks = await Task.find({ project: { $in: projectIds }, assignee: member._id })
    .select('title status priority dueDate project updatedAt labels')
    .populate({ path: 'project', select: 'name color' })
    .sort({ status: 1, dueDate: 1 })
    .limit(100);
  return { user: member.toJSON(), role: membership.role, joinedAt: membership.joinedAt, tasks };
}

export async function updateMemberRole(workspaceId: string, memberId: string, user: AuthUser, newRole: 'manager' | 'member') {
  const { workspace } = await loadWorkspaceForUser(workspaceId, user, { manager: true });
  const membership = workspace.members.find((m) => String(m.user) === memberId);
  if (!membership) throw notFound('Member');
  if (membership.role === 'owner') throw forbidden("The workspace owner's role cannot be changed");
  if (memberId === user.id) throw badRequest('You cannot change your own role');
  const previous = membership.role;
  membership.role = newRole;
  await workspace.save();
  const target = await User.findById(memberId).select('name');
  await recordActivity({
    workspace: workspace._id,
    actor: user._id,
    type: 'member.role_changed',
    message: `changed ${target?.name ?? 'a member'}'s role from ${previous} to ${newRole}`,
    meta: { userId: memberId, from: previous, to: newRole },
  });
  realtime.toWorkspace(workspace._id, 'members:changed', { workspaceId: String(workspace._id) });
  realtime.toUser(memberId, 'workspace:updated', { workspaceId: String(workspace._id) });
  return { userId: memberId, role: newRole };
}

export async function removeMember(workspaceId: string, memberId: string, user: AuthUser) {
  const { workspace, role } = await loadWorkspaceForUser(workspaceId, user);
  const isSelf = memberId === user.id;
  const membership = workspace.members.find((m) => String(m.user) === memberId);
  if (!membership) throw notFound('Member');
  if (membership.role === 'owner') throw forbidden('The workspace owner cannot be removed');
  if (!isSelf) {
    if (!isManagerRole(role)) throw forbidden('Only workspace owners and managers can remove members');
    if (membership.role === 'manager' && role !== 'owner') throw forbidden('Only the owner can remove a manager');
  }

  const memberObjectId = new Types.ObjectId(memberId);
  const projectIds = (await Project.find({ workspace: workspace._id }).select('_id').lean()).map((p) => p._id);
  await withTransaction(async (session) => {
    await Workspace.updateOne({ _id: workspace._id }, { $pull: { members: { user: memberObjectId } } }, { session });
    await Project.updateMany({ workspace: workspace._id }, { $pull: { members: memberObjectId } }, { session });
    // Open work goes back to the pool instead of pointing at someone who left.
    await Task.updateMany(
      { workspace: workspace._id, assignee: memberObjectId, status: { $ne: 'done' } },
      { $set: { assignee: null } },
      { session },
    );
  });

  realtime.revoke(memberId, rooms.workspace(workspace._id));
  projectIds.forEach((pid) => realtime.revoke(memberId, rooms.project(pid)));
  realtime.toUser(memberId, 'workspace:removed', { workspaceId: String(workspace._id) });
  realtime.toWorkspace(workspace._id, 'members:changed', { workspaceId: String(workspace._id) });

  const target = await User.findById(memberId).select('name');
  await recordActivity({
    workspace: workspace._id,
    actor: user._id,
    type: 'member.removed',
    message: isSelf ? 'left the workspace' : `removed ${target?.name ?? 'a member'} from the workspace`,
    meta: { userId: memberId },
  });
  return { userId: memberId };
}
