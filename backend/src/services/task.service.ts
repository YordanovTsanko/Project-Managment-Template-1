import { Types, type PipelineStage } from 'mongoose';
import { Comment, Notification, PUBLIC_USER_FIELDS, Task } from '../models/index.js';
import type { ProjectDoc } from '../models/Project.js';
import type { TaskDoc } from '../models/Task.js';
import { realtime } from '../sockets/realtime.js';
import type { AuthUser, TaskPriority, TaskStatus } from '../types/index.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { escapeRegex, pageMeta } from '../utils/http.js';
import {
  allowedTaskFieldsFor,
  idOf,
  isManagerRole,
  loadProjectForUser,
  loadTaskForUser,
  loadWorkspaceForUser,
  visibleProjectIds,
} from './access.service.js';
import { recordActivity, STATUS_LABEL } from './activity.service.js';
import { notify } from './notification.service.js';
import { removeFiles, requireStorage } from './storage.service.js';
import { withTransaction } from './transaction.js';

const GAP = 1024;
const MIN_GAP = 1e-6;

const TASK_POPULATE = [
  { path: 'assignee', select: PUBLIC_USER_FIELDS },
  { path: 'creator', select: PUBLIC_USER_FIELDS },
  { path: 'attachments.uploadedBy', select: 'name avatar' },
];

export interface TaskListQuery {
  q?: string;
  status: TaskStatus[];
  priority: TaskPriority[];
  assignee?: string;
  labels: string[];
  due?: 'overdue' | 'today' | 'week' | 'none';
  dueFrom?: string;
  dueTo?: string;
  sort: 'updated' | 'created' | 'dueDate' | 'priority' | 'position';
  order?: 'asc' | 'desc';
  page: number;
  limit: number;
}

function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Builds a MongoDB filter from validated query params. Every value is typed by Zod — no raw user objects reach the query. */
export function buildTaskFilter(base: Record<string, unknown>, q: TaskListQuery, userId: string) {
  const filter: Record<string, unknown> = { ...base };
  if (q.status.length) filter.status = { $in: q.status };
  if (q.priority.length) filter.priority = { $in: q.priority };
  if (q.assignee === 'me') filter.assignee = new Types.ObjectId(userId);
  else if (q.assignee === 'unassigned') filter.assignee = null;
  else if (q.assignee) filter.assignee = new Types.ObjectId(q.assignee);
  if (q.labels.length) filter.labels = { $all: q.labels };
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ title: rx }, { description: rx }, { labels: rx }];
  }
  const now = new Date();
  const due: Record<string, Date> = {};
  if (q.due === 'overdue') {
    due.$lt = now;
    filter.status = { $in: (q.status.length ? q.status : ['todo', 'in_progress', 'in_review']).filter((s) => s !== 'done') };
  } else if (q.due === 'today') {
    due.$gte = startOfDay();
    due.$lt = new Date(startOfDay().getTime() + 86_400_000);
  } else if (q.due === 'week') {
    due.$gte = startOfDay();
    due.$lt = new Date(startOfDay().getTime() + 7 * 86_400_000);
  }
  if (q.dueFrom) due.$gte = new Date(`${q.dueFrom}T00:00:00.000Z`);
  if (q.dueTo) due.$lt = new Date(new Date(`${q.dueTo}T00:00:00.000Z`).getTime() + 86_400_000);
  if (q.due === 'none') filter.dueDate = null;
  else if (Object.keys(due).length) filter.dueDate = { ...due, $ne: null };
  return filter;
}

function sortStage(q: TaskListQuery): Record<string, 1 | -1> {
  const dir = (fallback: 1 | -1) => (q.order ? (q.order === 'asc' ? 1 : -1) : fallback);
  switch (q.sort) {
    case 'created':
      return { createdAt: dir(-1), _id: 1 };
    case 'dueDate':
      // Tasks without a due date always sort last.
      return { _noDue: 1, dueDate: dir(1), _id: 1 };
    case 'priority':
      return { priorityRank: dir(-1), dueDate: 1, _id: 1 };
    case 'position':
      return { _statusOrder: 1, position: 1, _id: 1 };
    default:
      return { updatedAt: dir(-1), _id: 1 };
  }
}

async function runTaskQuery(
  filter: Record<string, unknown>,
  q: TaskListQuery,
  extraPopulate: Array<{ path: string; select: string }> = [],
) {
  const pipeline: PipelineStage[] = [
    { $match: filter },
    {
      $addFields: {
        _noDue: { $cond: [{ $eq: [{ $ifNull: ['$dueDate', null] }, null] }, 1, 0] },
        _statusOrder: { $indexOfArray: [['todo', 'in_progress', 'in_review', 'done'], '$status'] },
      },
    },
    { $sort: sortStage(q) },
    { $facet: { ids: [{ $skip: (q.page - 1) * q.limit }, { $limit: q.limit }, { $project: { _id: 1 } }], total: [{ $count: 'n' }] } },
  ];
  const [res] = await Task.aggregate<{ ids: { _id: Types.ObjectId }[]; total: { n: number }[] }>(pipeline);
  const ids = res?.ids.map((r) => r._id) ?? [];
  const total = res?.total[0]?.n ?? 0;
  const docs = await Task.find({ _id: { $in: ids } }).populate([...TASK_POPULATE, ...extraPopulate]);
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  return { items: ids.map((id) => byId.get(String(id))).filter(Boolean) as TaskDoc[], meta: pageMeta(q.page, q.limit, total) };
}

export async function listProjectTasks(projectId: string, user: AuthUser, q: TaskListQuery) {
  const { project } = await loadProjectForUser(projectId, user);
  return runTaskQuery(buildTaskFilter({ project: project._id }, q, user.id), q);
}

/** Tasks assigned to the current user across every project they can see in a workspace. */
export async function listMyTasks(workspaceId: string, user: AuthUser, q: TaskListQuery) {
  const { workspace, role } = await loadWorkspaceForUser(workspaceId, user);
  const projectIds = await visibleProjectIds(workspace._id, role, user.id);
  const filter = buildTaskFilter({ project: { $in: projectIds } }, { ...q, assignee: 'me' }, user.id);
  return runTaskQuery(filter, q, [{ path: 'project', select: 'name color' }]);
}

function assertAssignable(project: ProjectDoc, assignee: string | null | undefined) {
  if (assignee && !project.members.some((m) => String(m) === assignee)) {
    throw badRequest('Some fields are invalid', [{ path: 'assignee', message: 'Assignee must be a member of this project' }]);
  }
}

async function bottomPosition(projectId: Types.ObjectId, status: TaskStatus, excludeId?: Types.ObjectId) {
  const last = await Task.findOne({ project: projectId, status, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })
    .sort({ position: -1 })
    .select('position')
    .lean();
  return (last?.position ?? 0) + GAP;
}

function emitTask(event: string, task: TaskDoc) {
  realtime.toProject(task.project, event, task.toJSON());
}

export async function createTask(
  projectId: string,
  user: AuthUser,
  input: {
    title: string;
    description?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    assignee?: string | null;
    startDate?: Date | null;
    dueDate?: Date | null;
    labels?: string[];
  },
) {
  const { project } = await loadProjectForUser(projectId, user, { manager: true });
  if (project.archived) throw badRequest('Archived projects are read-only. Restore the project to add tasks.');
  assertAssignable(project, input.assignee);
  const status = input.status ?? 'todo';
  const task = await Task.create({
    ...input,
    status,
    workspace: project.workspace,
    project: project._id,
    creator: user._id,
    position: await bottomPosition(project._id, status),
    completedAt: status === 'done' ? new Date() : null,
  });
  await task.populate(TASK_POPULATE);

  await recordActivity({
    workspace: project.workspace,
    project: project._id,
    task: task._id,
    actor: user._id,
    type: 'task.created',
    message: `created task "${task.title}"`,
  });
  if (input.assignee) {
    await recordActivity({
      workspace: project.workspace,
      project: project._id,
      task: task._id,
      actor: user._id,
      type: 'task.assigned',
      message: `assigned "${task.title}" to ${(task.assignee as unknown as { name: string })?.name ?? 'someone'}`,
      meta: { assignee: input.assignee },
    });
    await notify([input.assignee], {
      type: 'task.assigned',
      title: `New task: ${task.title}`,
      message: `${user.name} assigned you a task in ${project.name}.`,
      link: `/projects/${project._id}?task=${task._id}`,
      actor: user._id,
      workspace: project.workspace,
      project: project._id,
      task: task._id,
    });
  }
  emitTask('task:created', task);
  return task;
}

export async function getTask(taskId: string, user: AuthUser) {
  const { task, role } = await loadTaskForUser(taskId, user);
  await task.populate([...TASK_POPULATE, { path: 'project', select: 'name color workspace members archived' }]);
  const editable = allowedTaskFieldsFor(task, role, user.id);
  return {
    ...task.toJSON(),
    permissions: {
      editableFields: editable === 'all' ? 'all' : [...editable],
      canDelete: isManagerRole(role),
      canManage: isManagerRole(role),
    },
  };
}

const FIELD_LABEL: Record<string, string> = {
  title: 'title',
  description: 'description',
  priority: 'priority',
  startDate: 'start date',
  dueDate: 'due date',
  labels: 'labels',
};

export async function updateTask(taskId: string, user: AuthUser, input: Record<string, unknown>) {
  const { task, project, role } = await loadTaskForUser(taskId, user);
  if (project.archived) throw badRequest('Archived projects are read-only.');
  const allowed = allowedTaskFieldsFor(task, role, user.id);
  if (allowed !== 'all') {
    const denied = Object.keys(input).filter((k) => !allowed.has(k));
    if (denied.length) throw forbidden(`You are not allowed to change: ${denied.join(', ')}`);
  }
  if ('assignee' in input) assertAssignable(project, input.assignee as string | null);

  const effectiveStart = (input.startDate !== undefined ? input.startDate : task.startDate) as Date | null;
  const effectiveDue = (input.dueDate !== undefined ? input.dueDate : task.dueDate) as Date | null;
  if (effectiveStart && effectiveDue && effectiveStart > effectiveDue) {
    throw badRequest('Some fields are invalid', [{ path: 'dueDate', message: 'Due date must be on or after the start date' }]);
  }

  const before = {
    status: task.status,
    assignee: task.assignee ? String(task.assignee) : null,
    dueDate: task.dueDate?.getTime() ?? null,
  };
  const changedFields = Object.entries(input)
    .filter(([k, v]) => {
      const cur = task.get(k);
      if (v instanceof Date || cur instanceof Date) return (v as Date | null)?.getTime?.() !== (cur as Date | null)?.getTime?.();
      if (Array.isArray(v)) return JSON.stringify(v) !== JSON.stringify(cur ?? []);
      if (k === 'assignee') return (v ?? null) !== (cur ? String(cur) : null);
      return v !== cur;
    })
    .map(([k]) => k);
  if (changedFields.length === 0) return getTask(taskId, user);

  task.set(input);
  const statusChanged = changedFields.includes('status');
  if (statusChanged) {
    task.position = await bottomPosition(task.project, task.status, task._id);
    task.completedAt = task.status === 'done' ? new Date() : null;
  }
  if (changedFields.includes('dueDate') && task.dueDate?.getTime() !== before.dueDate) task.set('dueSoonNotifiedAt', null);
  await task.save();
  await task.populate(TASK_POPULATE);

  await afterTaskChange({ task, project, user, before, changedFields });
  return getTask(taskId, user);
}

async function afterTaskChange(ctx: {
  task: TaskDoc;
  project: ProjectDoc;
  user: AuthUser;
  before: { status: string; assignee: string | null };
  changedFields: string[];
}) {
  const { task, project, user, before, changedFields } = ctx;
  const base = { workspace: project.workspace, project: project._id, task: task._id, actor: user._id };
  const link = `/projects/${project._id}?task=${task._id}`;
  const assigneeId = idOf(task.assignee);
  const creatorId = idOf(task.creator);

  if (changedFields.includes('status') && before.status !== task.status) {
    const done = task.status === 'done';
    await recordActivity({
      ...base,
      type: done ? 'task.completed' : 'task.status_changed',
      message: done ? `completed "${task.title}"` : `moved "${task.title}" to ${STATUS_LABEL[task.status]}`,
      meta: { from: before.status, to: task.status },
    });
    await notify([assigneeId, creatorId], {
      type: 'task.updated',
      title: done ? `Completed: ${task.title}` : `${task.title} → ${STATUS_LABEL[task.status]}`,
      message: `${user.name} changed the status from ${STATUS_LABEL[before.status]} to ${STATUS_LABEL[task.status]}.`,
      link,
      ...base,
    });
  }

  if (changedFields.includes('assignee') && before.assignee !== assigneeId) {
    const name = (task.assignee as unknown as { name?: string } | null)?.name;
    await recordActivity({
      ...base,
      type: 'task.assigned',
      message: assigneeId ? `assigned "${task.title}" to ${name ?? 'someone'}` : `unassigned "${task.title}"`,
      meta: { from: before.assignee, to: assigneeId },
    });
    if (assigneeId) {
      await notify([assigneeId], {
        type: 'task.assigned',
        title: `Assigned to you: ${task.title}`,
        message: `${user.name} assigned you a task in ${project.name}.`,
        link,
        ...base,
      });
    }
  }

  const otherFields = changedFields.filter((f) => f !== 'status' && f !== 'assignee');
  if (otherFields.length) {
    await recordActivity({
      ...base,
      type: 'task.updated',
      message: `updated the ${otherFields.map((f) => FIELD_LABEL[f] ?? f).join(', ')} of "${task.title}"`,
      meta: { fields: otherFields },
    });
    await notify([assigneeId, creatorId], {
      type: 'task.updated',
      title: `Updated: ${task.title}`,
      message: `${user.name} changed the ${otherFields.map((f) => FIELD_LABEL[f] ?? f).join(', ')}.`,
      link,
      ...base,
    });
  }
  emitTask('task:updated', task);
}

/**
 * Kanban drag-and-drop. The client names the neighbours at the drop position;
 * the server computes a position between them, rebalancing the column when
 * the gap becomes too small. Positions are always derived server-side.
 */
export async function moveTask(
  taskId: string,
  user: AuthUser,
  input: { status: TaskStatus; prevTaskId?: string | null; nextTaskId?: string | null },
) {
  const { task, project, role } = await loadTaskForUser(taskId, user);
  if (project.archived) throw badRequest('Archived projects are read-only.');
  const allowed = allowedTaskFieldsFor(task, role, user.id);
  if (allowed !== 'all' && !allowed.has('status')) throw forbidden();

  const neighbourIds = [input.prevTaskId, input.nextTaskId].filter((x): x is string => Boolean(x) && x !== taskId);
  const neighbours = await Task.find({ _id: { $in: neighbourIds }, project: project._id, status: input.status })
    .select('position')
    .lean();
  const pos = (id?: string | null) => (id ? neighbours.find((n) => String(n._id) === id)?.position : undefined);

  const compute = async (): Promise<number> => {
    const prev = pos(input.prevTaskId);
    const next = pos(input.nextTaskId);
    if (prev !== undefined && next !== undefined) return (prev + next) / 2;
    if (prev !== undefined) return prev + GAP;
    if (next !== undefined) return next - GAP;
    // Explicit "top of column" request whose neighbour could not be resolved.
    if (input.prevTaskId === null && input.nextTaskId) {
      const first = await Task.findOne({ project: project._id, status: input.status, _id: { $ne: task._id } })
        .sort({ position: 1 })
        .lean();
      return (first?.position ?? GAP) - GAP;
    }
    return bottomPosition(project._id, input.status, task._id);
  };

  let position = await compute();
  const prev = pos(input.prevTaskId);
  const next = pos(input.nextTaskId);
  if (prev !== undefined && next !== undefined && next - prev < MIN_GAP) {
    await rebalanceColumn(project._id, input.status, task._id);
    const fresh = await Task.find({ _id: { $in: neighbourIds } })
      .select('position')
      .lean();
    const p = fresh.find((n) => String(n._id) === input.prevTaskId)?.position ?? 0;
    const n = fresh.find((x) => String(x._id) === input.nextTaskId)?.position ?? p + GAP * 2;
    position = (p + n) / 2;
  }

  const before = { status: task.status, assignee: task.assignee ? String(task.assignee) : null };
  task.position = position;
  if (task.status !== input.status) {
    task.status = input.status;
    task.completedAt = input.status === 'done' ? new Date() : null;
  }
  await task.save();
  await task.populate(TASK_POPULATE);
  if (before.status !== task.status) {
    await afterTaskChange({ task, project, user, before, changedFields: ['status'] });
  } else {
    emitTask('task:updated', task);
  }
  return task;
}

async function rebalanceColumn(projectId: Types.ObjectId, status: TaskStatus, excludeId: Types.ObjectId) {
  const tasks = await Task.find({ project: projectId, status, _id: { $ne: excludeId } })
    .sort({ position: 1 })
    .select('_id')
    .lean();
  if (!tasks.length) return;
  await Task.bulkWrite(tasks.map((t, i) => ({ updateOne: { filter: { _id: t._id }, update: { $set: { position: (i + 1) * GAP } } } })));
}

export async function deleteTask(taskId: string, user: AuthUser) {
  const { task, project, role } = await loadTaskForUser(taskId, user);
  if (!isManagerRole(role)) throw forbidden('Only workspace owners and managers can delete tasks');
  const files = task.attachments.map((a) => ({ publicId: a.publicId, resourceType: a.resourceType }));
  await withTransaction(async (session) => {
    await Comment.deleteMany({ task: task._id }, { session });
    await Notification.deleteMany({ task: task._id }, { session });
    await Task.deleteOne({ _id: task._id }, { session });
  });
  await removeFiles(files);
  await recordActivity({
    workspace: project.workspace,
    project: project._id,
    actor: user._id,
    type: 'task.deleted',
    message: `deleted task "${task.title}"`,
  });
  realtime.toProject(project._id, 'task:deleted', { id: String(task._id), project: String(project._id) });
  return { id: String(task._id) };
}

// ----------------------------------------------------------- attachments

export async function addAttachment(taskId: string, user: AuthUser, file: Express.Multer.File) {
  const storage = requireStorage();
  const { task, project } = await loadTaskForUser(taskId, user);
  if (project.archived) throw badRequest('Archived projects are read-only.');
  if (task.attachments.length >= 20) throw badRequest('A task can have at most 20 attachments');
  const resourceType = file.mimetype.startsWith('image/') ? 'image' : 'raw';
  const stored = await storage.upload(file.buffer, { folder: `attachments/${project._id}`, resourceType, filename: file.originalname });
  task.attachments.push({
    url: stored.url,
    publicId: stored.publicId,
    resourceType,
    name: file.originalname.slice(0, 255),
    size: file.size,
    mimeType: file.mimetype,
    uploadedBy: user._id,
    uploadedAt: new Date(),
  });
  await task.save();
  await task.populate(TASK_POPULATE);
  await recordActivity({
    workspace: project.workspace,
    project: project._id,
    task: task._id,
    actor: user._id,
    type: 'task.attachment_added',
    message: `attached ${file.originalname} to "${task.title}"`,
  });
  emitTask('task:updated', task);
  return getTask(taskId, user);
}

export async function removeAttachment(taskId: string, attachmentId: string, user: AuthUser) {
  const { task, role } = await loadTaskForUser(taskId, user);
  const att = task.attachments.id(attachmentId);
  if (!att) throw notFound('Attachment');
  if (!isManagerRole(role) && idOf(att.uploadedBy) !== user.id) throw forbidden('You can only remove attachments you uploaded');
  const file = { publicId: att.publicId, resourceType: att.resourceType };
  att.deleteOne();
  await task.save();
  await task.populate(TASK_POPULATE);
  await removeFiles([file]);
  emitTask('task:updated', task);
  return getTask(taskId, user);
}

// -------------------------------------------------------------- comments

export async function listComments(taskId: string, user: AuthUser, q: { page: number; limit: number }) {
  const { task } = await loadTaskForUser(taskId, user);
  const filter = { task: task._id };
  const [items, total] = await Promise.all([
    Comment.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .populate({ path: 'author', select: PUBLIC_USER_FIELDS }),
    Comment.countDocuments(filter),
  ]);
  return { items, meta: pageMeta(q.page, q.limit, total) };
}

export async function addComment(taskId: string, user: AuthUser, body: string) {
  const { task, project } = await loadTaskForUser(taskId, user);
  const comment = await Comment.create({ workspace: project.workspace, project: project._id, task: task._id, author: user._id, body });
  await Task.updateOne({ _id: task._id }, { $inc: { commentCount: 1 } });
  await comment.populate({ path: 'author', select: PUBLIC_USER_FIELDS });
  await recordActivity({
    workspace: project.workspace,
    project: project._id,
    task: task._id,
    actor: user._id,
    type: 'comment.added',
    message: `commented on "${task.title}"`,
    meta: { commentId: String(comment._id) },
  });
  const previousCommenters = await Comment.distinct('author', { task: task._id });
  await notify([task.assignee, task.creator, ...previousCommenters], {
    type: 'comment.added',
    title: `New comment on ${task.title}`,
    message: `${user.name}: ${body.length > 120 ? `${body.slice(0, 117)}…` : body}`,
    link: `/projects/${project._id}?task=${task._id}`,
    actor: user._id,
    workspace: project.workspace,
    project: project._id,
    task: task._id,
  });
  realtime.toProject(project._id, 'comment:created', { taskId: String(task._id), comment: comment.toJSON() });
  return comment;
}

async function loadComment(commentId: string, user: AuthUser) {
  const comment = await Comment.findById(commentId);
  if (!comment) throw notFound('Comment');
  const ctx = await loadTaskForUser(String(comment.task), user).catch(() => {
    throw notFound('Comment');
  });
  return { comment, ...ctx };
}

export async function updateComment(commentId: string, user: AuthUser, body: string) {
  const { comment, project } = await loadComment(commentId, user);
  if (String(comment.author) !== user.id) throw forbidden('You can only edit your own comments');
  comment.body = body;
  comment.editedAt = new Date();
  await comment.save();
  await comment.populate({ path: 'author', select: PUBLIC_USER_FIELDS });
  realtime.toProject(project._id, 'comment:updated', { taskId: String(comment.task), comment: comment.toJSON() });
  return comment;
}

export async function deleteComment(commentId: string, user: AuthUser) {
  const { comment, project, role } = await loadComment(commentId, user);
  if (String(comment.author) !== user.id && !isManagerRole(role)) throw forbidden('You can only delete your own comments');
  await comment.deleteOne();
  await Task.updateOne({ _id: comment.task, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } });
  realtime.toProject(project._id, 'comment:deleted', { taskId: String(comment.task), commentId: String(comment._id) });
  return { id: String(comment._id) };
}
