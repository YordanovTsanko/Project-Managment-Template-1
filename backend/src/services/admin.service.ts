import type { Types } from 'mongoose';
import { getPlatformSettings, PlatformSetting, Project, PUBLIC_USER_FIELDS, Task, User, Workspace } from '../models/index.js';
import { realtime } from '../sockets/realtime.js';
import type { AuthUser, PlatformRole } from '../types/index.js';
import { badRequest, notFound } from '../utils/errors.js';
import { progressFor } from './project.service.js';
import { escapeRegex, pageMeta } from '../utils/http.js';

export async function platformStats() {
  const [usersByRole, activeUsers, disabledUsers, workspaces, projects, archivedProjects, taskAgg, newUsers] = await Promise.all([
    User.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ isActive: false }),
    Workspace.countDocuments(),
    Project.countDocuments({ archived: false }),
    Project.countDocuments({ archived: true }),
    Task.aggregate<{ total: number; done: number }>([
      { $group: { _id: null, total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } } } },
    ]),
    User.countDocuments({ createdAt: { $gte: new Date(Date.now() - 30 * 86_400_000) } }),
  ]);
  return {
    users: {
      total: activeUsers + disabledUsers,
      active: activeUsers,
      disabled: disabledUsers,
      newLast30Days: newUsers,
      byRole: Object.fromEntries(usersByRole.map((r) => [r._id, r.count])),
    },
    workspaces,
    projects: { active: projects, archived: archivedProjects },
    tasks: { total: taskAgg[0]?.total ?? 0, completed: taskAgg[0]?.done ?? 0 },
  };
}

export async function listUsers(q: { q?: string; role?: PlatformRole; status?: 'active' | 'disabled'; page: number; limit: number }) {
  const filter: Record<string, unknown> = {};
  if (q.role) filter.role = q.role;
  if (q.status) filter.isActive = q.status === 'active';
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit),
    User.countDocuments(filter),
  ]);
  const counts = await Workspace.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $unwind: '$members' },
    { $match: { 'members.user': { $in: items.map((u) => u._id) } } },
    { $group: { _id: '$members.user', count: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c.count]));
  return {
    items: items.map((u) => ({ ...u.toJSON(), workspaceCount: map.get(String(u._id)) ?? 0 })),
    meta: pageMeta(q.page, q.limit, total),
  };
}

export async function updateUser(admin: AuthUser, userId: string, input: { role?: PlatformRole; isActive?: boolean }) {
  if (userId === admin.id) throw badRequest('You cannot change your own role or status');
  const user = await User.findById(userId).select('+tokenVersion');
  if (!user) throw notFound('User');
  if (input.role) user.role = input.role;
  if (input.isActive !== undefined) {
    user.isActive = input.isActive;
    // Disabling revokes every session immediately.
    if (!input.isActive) user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  }
  await user.save();
  if (input.isActive === false) realtime.disconnectUser(userId);
  return user.toJSON();
}

export async function listWorkspaces(q: { q?: string; page: number; limit: number }) {
  const filter: Record<string, unknown> = q.q ? { name: new RegExp(escapeRegex(q.q), 'i') } : {};
  const [items, total] = await Promise.all([
    Workspace.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .populate({ path: 'owner', select: PUBLIC_USER_FIELDS }),
    Workspace.countDocuments(filter),
  ]);
  const ids = items.map((w) => w._id);
  const [pc, tc] = await Promise.all([
    Project.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { workspace: { $in: ids } } },
      { $group: { _id: '$workspace', count: { $sum: 1 } } },
    ]),
    Task.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { workspace: { $in: ids } } },
      { $group: { _id: '$workspace', count: { $sum: 1 } } },
    ]),
  ]);
  const pm = new Map(pc.map((x) => [String(x._id), x.count]));
  const tm = new Map(tc.map((x) => [String(x._id), x.count]));
  return {
    items: items.map((w) => ({
      ...w.toJSON(),
      members: undefined,
      memberCount: w.members.length,
      projectCount: pm.get(String(w._id)) ?? 0,
      taskCount: tm.get(String(w._id)) ?? 0,
    })),
    meta: pageMeta(q.page, q.limit, total),
  };
}

export async function listProjects(q: { q?: string; page: number; limit: number }) {
  const filter: Record<string, unknown> = q.q ? { name: new RegExp(escapeRegex(q.q), 'i') } : {};
  const [items, total] = await Promise.all([
    Project.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .populate({ path: 'owner', select: PUBLIC_USER_FIELDS })
      .populate({ path: 'workspace', select: 'name color' }),
    Project.countDocuments(filter),
  ]);
  const progress = await progressFor(items.map((p) => p._id));
  return {
    items: items.map((p) => ({
      ...p.toJSON(),
      members: undefined,
      memberCount: p.members.length,
      taskStats: progress.get(String(p._id)) ?? { total: 0, done: 0, overdue: 0, progress: 0 },
    })),
    meta: pageMeta(q.page, q.limit, total),
  };
}

export async function getSettings() {
  return (await getPlatformSettings())!.toJSON();
}

export async function updateSettings(input: {
  allowRegistration?: boolean;
  defaultUserRole?: 'member' | 'project_manager';
  announcement?: string;
}) {
  await getPlatformSettings();
  const s = await PlatformSetting.findOneAndUpdate({ key: 'platform' }, { $set: input }, { returnDocument: 'after', runValidators: true });
  return s!.toJSON();
}
