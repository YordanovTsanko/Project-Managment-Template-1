import { type Types } from 'mongoose';
import { Activity, Project, PUBLIC_USER_FIELDS, Task } from '../models/index.js';
import type { AuthUser } from '../types/index.js';
import { loadWorkspaceForUser, visibleProjectIds } from './access.service.js';
import { progressFor } from './project.service.js';

const DAY = 86_400_000;

/** All numbers come from live aggregation over the projects the user is allowed to see. */
export async function workspaceDashboard(workspaceId: string, user: AuthUser) {
  const { workspace, role } = await loadWorkspaceForUser(workspaceId, user);
  const projectIds = await visibleProjectIds(workspace._id, role, user.id);
  const now = new Date();
  // Day buckets are computed in UTC to match MongoDB's $dateToString.
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const trendStart = new Date(today.getTime() - 13 * DAY);
  const taskMatch = { project: { $in: projectIds } };

  const [projectCounts, taskCounts, byPriority, upcoming, recentActivity, completedTrend, createdTrend, topProjects] = await Promise.all([
    Project.aggregate<{ total: number; active: number; completed: number; archived: number }>([
      { $match: { _id: { $in: projectIds } } },
      {
        $group: {
          _id: null,
          total: { $sum: { $cond: ['$archived', 0, 1] } },
          active: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'active'] }, { $eq: ['$archived', false] }] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          archived: { $sum: { $cond: ['$archived', 1, 0] } },
        },
      },
    ]),
    Task.aggregate<{
      _id: null;
      total: number;
      done: number;
      overdue: number;
      mine: number;
      mineOpen: number;
      todo: number;
      in_progress: number;
      in_review: number;
    }>([
      { $match: taskMatch },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
          todo: { $sum: { $cond: [{ $eq: ['$status', 'todo'] }, 1, 0] } },
          in_progress: { $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
          in_review: { $sum: { $cond: [{ $eq: ['$status', 'in_review'] }, 1, 0] } },
          overdue: {
            $sum: { $cond: [{ $and: [{ $ne: ['$status', 'done'] }, { $ne: ['$dueDate', null] }, { $lt: ['$dueDate', now] }] }, 1, 0] },
          },
          mine: { $sum: { $cond: [{ $eq: ['$assignee', user._id] }, 1, 0] } },
          mineOpen: { $sum: { $cond: [{ $and: [{ $eq: ['$assignee', user._id] }, { $ne: ['$status', 'done'] }] }, 1, 0] } },
        },
      },
    ]),
    Task.aggregate<{ _id: string; count: number }>([
      { $match: { ...taskMatch, status: { $ne: 'done' } } },
      { $group: { _id: '$priority', count: { $sum: 1 } } },
    ]),
    Task.find({ ...taskMatch, status: { $ne: 'done' }, dueDate: { $gte: today, $lte: new Date(today.getTime() + 14 * DAY) } })
      .sort({ dueDate: 1 })
      .limit(8)
      .populate({ path: 'assignee', select: PUBLIC_USER_FIELDS })
      .populate({ path: 'project', select: 'name color' }),
    Activity.find({ workspace: workspace._id, $or: [{ project: { $in: projectIds } }, { project: null }] })
      .sort({ createdAt: -1 })
      .limit(12)
      .populate({ path: 'actor', select: PUBLIC_USER_FIELDS })
      .populate({ path: 'project', select: 'name color' }),
    Task.aggregate<{ _id: string; count: number }>([
      { $match: { ...taskMatch, completedAt: { $gte: trendStart } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } }, count: { $sum: 1 } } },
    ]),
    Task.aggregate<{ _id: string; count: number }>([
      { $match: { ...taskMatch, createdAt: { $gte: trendStart } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
    Project.find({ _id: { $in: projectIds }, archived: false })
      .sort({ updatedAt: -1 })
      .limit(6)
      .select('name color status dueDate'),
  ]);

  const t = taskCounts[0];
  const p = projectCounts[0];
  const completedMap = new Map(completedTrend.map((r) => [r._id, r.count]));
  const createdMap = new Map(createdTrend.map((r) => [r._id, r.count]));
  const trend = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(trendStart.getTime() + i * DAY).toISOString().slice(0, 10);
    return { date: d, completed: completedMap.get(d) ?? 0, created: createdMap.get(d) ?? 0 };
  });
  const progress = await progressFor(topProjects.map((x) => x._id as Types.ObjectId));

  return {
    projects: { total: p?.total ?? 0, active: p?.active ?? 0, completed: p?.completed ?? 0, archived: p?.archived ?? 0 },
    tasks: {
      total: t?.total ?? 0,
      completed: t?.done ?? 0,
      overdue: t?.overdue ?? 0,
      assignedToMe: t?.mine ?? 0,
      assignedToMeOpen: t?.mineOpen ?? 0,
      byStatus: { todo: t?.todo ?? 0, in_progress: t?.in_progress ?? 0, in_review: t?.in_review ?? 0, done: t?.done ?? 0 },
      byPriority: Object.fromEntries(byPriority.map((r) => [r._id, r.count])),
    },
    trend,
    projectProgress: topProjects.map((x) => ({
      id: String(x._id),
      name: x.name,
      color: x.color,
      status: x.status,
      dueDate: x.dueDate,
      ...(progress.get(String(x._id)) ?? { total: 0, done: 0, overdue: 0, progress: 0 }),
    })),
    upcomingDeadlines: upcoming,
    recentActivity,
  };
}
