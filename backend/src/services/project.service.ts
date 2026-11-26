import { Types } from 'mongoose';
import { Activity, Comment, Notification, Project, PUBLIC_USER_FIELDS, Task, User } from '../models/index.js';
import type { ProjectDoc } from '../models/Project.js';
import { realtime, rooms } from '../sockets/realtime.js';
import type { AuthUser, ProjectStatus, WorkspaceRole } from '../types/index.js';
import { badRequest, notFound } from '../utils/errors.js';
import { escapeRegex, pageMeta } from '../utils/http.js';
import { isManagerRole, loadProjectForUser, loadWorkspaceForUser, memberRole } from './access.service.js';
import { recordActivity } from './activity.service.js';
import { notify } from './notification.service.js';
import { removeFiles, requireStorage } from './storage.service.js';
import { withTransaction } from './transaction.js';

interface ProjectInput {
  name?: string;
  description?: string;
  color?: string;
  status?: ProjectStatus;
  startDate?: Date | null;
  dueDate?: Date | null;
}

export async function progressFor(projectIds: Types.ObjectId[]) {
  const rows = await Task.aggregate<{ _id: Types.ObjectId; total: number; done: number; overdue: number }>([
    { $match: { project: { $in: projectIds } } },
    {
      $group: {
        _id: '$project',
        total: { $sum: 1 },
        done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
        overdue: {
          $sum: { $cond: [{ $and: [{ $ne: ['$status', 'done'] }, { $ne: ['$dueDate', null] }, { $lt: ['$dueDate', new Date()] }] }, 1, 0] },
        },
      },
    },
  ]);
  return new Map(
    rows.map((r) => [
      String(r._id),
      { total: r.total, done: r.done, overdue: r.overdue, progress: r.total ? Math.round((r.done / r.total) * 100) : 0 },
    ]),
  );
}

const EMPTY_PROGRESS = { total: 0, done: 0, overdue: 0, progress: 0 };

function serialize(project: ProjectDoc, role: WorkspaceRole, stats = EMPTY_PROGRESS) {
  return { ...project.toJSON(), taskStats: stats, progress: stats.progress, canManage: isManagerRole(role) };
}

export async function listProjects(
  workspaceId: string,
  user: AuthUser,
  query: { q?: string; status?: ProjectStatus; archived: 'true' | 'false' | 'all'; sort: string; page: number; limit: number },
) {
  const { workspace, role } = await loadWorkspaceForUser(workspaceId, user);
  const filter: Record<string, unknown> = { workspace: workspace._id };
  if (!isManagerRole(role)) filter.members = user._id;
  if (query.archived !== 'all') filter.archived = query.archived === 'true';
  if (query.status) filter.status = query.status;
  if (query.q) filter.name = new RegExp(escapeRegex(query.q), 'i');

  const sort: Record<string, 1 | -1> =
    query.sort === 'name'
      ? { name: 1 }
      : query.sort === 'created'
        ? { createdAt: -1 }
        : query.sort === 'dueDate'
          ? { dueDate: 1 }
          : { updatedAt: -1 };

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .sort({ ...sort, _id: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .populate({ path: 'owner', select: PUBLIC_USER_FIELDS })
      .populate({ path: 'members', select: PUBLIC_USER_FIELDS }),
    Project.countDocuments(filter),
  ]);
  const progress = await progressFor(projects.map((p) => p._id));
  return {
    items: projects.map((p) => serialize(p, role, progress.get(String(p._id)))),
    meta: pageMeta(query.page, query.limit, total),
  };
}

export async function createProject(workspaceId: string, user: AuthUser, input: ProjectInput & { name: string; memberIds?: string[] }) {
  const { workspace } = await loadWorkspaceForUser(workspaceId, user, { manager: true });
  const memberIds = [...new Set([user.id, ...(input.memberIds ?? [])])];
  const outsiders = memberIds.filter((id) => !memberRole(workspace, id));
  if (outsiders.length) throw badRequest('All project members must belong to the workspace', { invalidMemberIds: outsiders });

  const { memberIds: _ignored, ...fields } = input;
  const project = await Project.create({ ...fields, workspace: workspace._id, owner: user._id, members: memberIds });
  await recordActivity({
    workspace: workspace._id,
    project: project._id,
    actor: user._id,
    type: 'project.created',
    message: `created the project "${project.name}"`,
  });
  const others = memberIds.filter((id) => id !== user.id);
  if (others.length) {
    await notify(others, {
      type: 'member.joined',
      title: `You were added to ${project.name}`,
      message: `${user.name} added you to a new project.`,
      link: `/projects/${project._id}`,
      actor: user._id,
      workspace: workspace._id,
      project: project._id,
    });
  }
  realtime.toWorkspace(workspace._id, 'projects:changed', { workspaceId: String(workspace._id) });
  await project.populate([
    { path: 'owner', select: PUBLIC_USER_FIELDS },
    { path: 'members', select: PUBLIC_USER_FIELDS },
  ]);
  return serialize(project, 'owner');
}

export async function getProject(projectId: string, user: AuthUser) {
  const { project, role, workspace } = await loadProjectForUser(projectId, user);
  await project.populate([
    { path: 'owner', select: PUBLIC_USER_FIELDS },
    { path: 'members', select: PUBLIC_USER_FIELDS },
  ]);
  const progress = await progressFor([project._id]);
  return { ...serialize(project, role, progress.get(String(project._id))), workspaceName: workspace.name, myRole: role };
}

export async function updateProject(projectId: string, user: AuthUser, input: ProjectInput) {
  const { project, role } = await loadProjectForUser(projectId, user, { manager: true });
  const effectiveStart = input.startDate !== undefined ? input.startDate : project.startDate;
  const effectiveDue = input.dueDate !== undefined ? input.dueDate : project.dueDate;
  if (effectiveStart && effectiveDue && effectiveStart > effectiveDue) {
    throw badRequest('Some fields are invalid', [{ path: 'dueDate', message: 'Due date must be on or after the start date' }]);
  }
  const changed = Object.keys(input);
  project.set(input);
  await project.save();
  await recordActivity({
    workspace: project.workspace,
    project: project._id,
    actor: user._id,
    type: 'project.updated',
    message: `updated project ${changed.join(', ')}`,
    meta: { fields: changed },
  });
  realtime.toProject(project._id, 'project:updated', { projectId: String(project._id) });
  realtime.toWorkspace(project.workspace, 'projects:changed', { workspaceId: String(project.workspace) });
  return getProject(projectId, user).then((p) => ({ ...p, canManage: isManagerRole(role) }));
}

export async function setArchived(projectId: string, user: AuthUser, archived: boolean) {
  const { project } = await loadProjectForUser(projectId, user, { manager: true });
  project.archived = archived;
  project.archivedAt = archived ? new Date() : undefined;
  await project.save();
  await recordActivity({
    workspace: project.workspace,
    project: project._id,
    actor: user._id,
    type: archived ? 'project.archived' : 'project.unarchived',
    message: archived ? `archived the project "${project.name}"` : `restored the project "${project.name}"`,
  });
  realtime.toProject(project._id, 'project:updated', { projectId: String(project._id) });
  realtime.toWorkspace(project.workspace, 'projects:changed', { workspaceId: String(project.workspace) });
  return getProject(projectId, user);
}

export async function deleteProject(projectId: string, user: AuthUser) {
  const { project } = await loadProjectForUser(projectId, user, { manager: true });
  const files: Array<{ publicId?: string | null; resourceType?: string | null }> = [];
  (await Task.find({ project: project._id }).select('attachments').lean()).forEach((t) => t.attachments.forEach((a) => files.push(a)));
  if (project.coverImage?.publicId) files.push({ publicId: project.coverImage.publicId, resourceType: 'image' });

  await withTransaction(async (session) => {
    const filter = { project: project._id };
    await Comment.deleteMany(filter, { session });
    await Task.deleteMany(filter, { session });
    await Activity.deleteMany(filter, { session });
    await Notification.deleteMany(filter, { session });
    await Project.deleteOne({ _id: project._id }, { session });
  });
  await removeFiles(files);

  realtime.toProject(project._id, 'project:deleted', { projectId: String(project._id) });
  realtime.server?.in(rooms.project(project._id)).socketsLeave(rooms.project(project._id));
  realtime.toWorkspace(project.workspace, 'projects:changed', { workspaceId: String(project.workspace) });
  await recordActivity({
    workspace: project.workspace,
    actor: user._id,
    type: 'project.updated',
    message: `deleted the project "${project.name}"`,
  });
  return { id: String(project._id) };
}

export async function addProjectMember(projectId: string, user: AuthUser, memberId: string) {
  const { project, workspace } = await loadProjectForUser(projectId, user, { manager: true });
  if (!memberRole(workspace, memberId)) throw badRequest('User is not a member of this workspace');
  if (project.members.some((m) => String(m) === memberId)) return getProject(projectId, user);

  const existing = project.members.map(String);
  project.members.push(new Types.ObjectId(memberId));
  await project.save();
  const added = await User.findById(memberId).select('name');
  await recordActivity({
    workspace: project.workspace,
    project: project._id,
    actor: user._id,
    type: 'project.member_added',
    message: `added ${added?.name ?? 'a member'} to the project`,
    meta: { userId: memberId },
  });
  await notify([memberId], {
    type: 'member.joined',
    title: `You were added to ${project.name}`,
    message: `${user.name} added you to the project.`,
    link: `/projects/${project._id}`,
    actor: user._id,
    workspace: project.workspace,
    project: project._id,
  });
  await notify(existing, {
    type: 'member.joined',
    title: `${added?.name ?? 'A new member'} joined ${project.name}`,
    link: `/projects/${project._id}`,
    actor: user._id,
    workspace: project.workspace,
    project: project._id,
  });
  realtime.toProject(project._id, 'project:updated', { projectId: String(project._id) });
  realtime.toUser(memberId, 'projects:changed', { workspaceId: String(project.workspace) });
  return getProject(projectId, user);
}

export async function removeProjectMember(projectId: string, user: AuthUser, memberId: string) {
  const { project } = await loadProjectForUser(projectId, user, { manager: true });
  if (String(project.owner) === memberId) throw badRequest('The project owner cannot be removed from the project');
  if (!project.members.some((m) => String(m) === memberId)) throw notFound('Project member');
  const memberObjectId = new Types.ObjectId(memberId);
  await withTransaction(async (session) => {
    await Project.updateOne({ _id: project._id }, { $pull: { members: memberObjectId } }, { session });
    await Task.updateMany(
      { project: project._id, assignee: memberObjectId, status: { $ne: 'done' } },
      { $set: { assignee: null } },
      { session },
    );
  });
  realtime.revoke(memberId, rooms.project(project._id));
  realtime.toUser(memberId, 'projects:changed', { workspaceId: String(project.workspace) });
  realtime.toProject(project._id, 'project:updated', { projectId: String(project._id) });
  realtime.toProject(project._id, 'tasks:refresh', { projectId: String(project._id) });
  const removed = await User.findById(memberId).select('name');
  await recordActivity({
    workspace: project.workspace,
    project: project._id,
    actor: user._id,
    type: 'project.member_removed',
    message: `removed ${removed?.name ?? 'a member'} from the project`,
    meta: { userId: memberId },
  });
  return getProject(projectId, user);
}

export async function setProjectCover(projectId: string, user: AuthUser, file: Express.Multer.File) {
  const storage = requireStorage();
  const { project } = await loadProjectForUser(projectId, user, { manager: true });
  const stored = await storage.upload(file.buffer, { folder: 'project-covers', resourceType: 'image', filename: file.originalname });
  const old = project.coverImage?.publicId;
  project.coverImage = { url: stored.url, publicId: stored.publicId };
  await project.save();
  if (old) await removeFiles([{ publicId: old, resourceType: 'image' }]);
  realtime.toProject(project._id, 'project:updated', { projectId: String(project._id) });
  return getProject(projectId, user);
}

export async function removeProjectCover(projectId: string, user: AuthUser) {
  const { project } = await loadProjectForUser(projectId, user, { manager: true });
  const old = project.coverImage?.publicId;
  project.set('coverImage', undefined);
  await project.save();
  if (old) await removeFiles([{ publicId: old, resourceType: 'image' }]);
  return getProject(projectId, user);
}

export async function listProjectActivity(projectId: string, user: AuthUser, query: { page: number; limit: number }) {
  const { project } = await loadProjectForUser(projectId, user);
  const filter = { project: project._id };
  const [items, total] = await Promise.all([
    Activity.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .populate({ path: 'actor', select: PUBLIC_USER_FIELDS }),
    Activity.countDocuments(filter),
  ]);
  return { items, meta: pageMeta(query.page, query.limit, total) };
}

export async function projectStats(projectId: string, user: AuthUser) {
  const { project } = await loadProjectForUser(projectId, user);
  const now = new Date();
  const [byStatus, byPriority, byAssignee, overdue] = await Promise.all([
    Task.aggregate([{ $match: { project: project._id } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Task.aggregate([{ $match: { project: project._id, status: { $ne: 'done' } } }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
    Task.aggregate([
      { $match: { project: project._id, assignee: { $ne: null } } },
      {
        $group: {
          _id: '$assignee',
          open: { $sum: { $cond: [{ $ne: ['$status', 'done'] }, 1, 0] } },
          done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
          pipeline: [{ $project: { name: 1, avatar: { url: 1 } } }],
        },
      },
      { $unwind: '$user' },
      { $sort: { open: -1 } },
    ]),
    Task.countDocuments({ project: project._id, status: { $ne: 'done' }, dueDate: { $lt: now, $ne: null } }),
  ]);
  return {
    byStatus: Object.fromEntries(byStatus.map((r) => [r._id, r.count])),
    byPriority: Object.fromEntries(byPriority.map((r) => [r._id, r.count])),
    workload: byAssignee.map((r) => ({
      user: { id: String(r.user._id), name: r.user.name, avatar: r.user.avatar ?? null },
      open: r.open,
      done: r.done,
    })),
    overdue,
  };
}
