import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from '../types/index.js';
import { csvList, objectId, optionalDate, pagination, searchString } from './common.js';

export const taskIdParams = z.object({ taskId: objectId });
export const attachmentParams = z.object({ taskId: objectId, attachmentId: objectId });
export const commentIdParams = z.object({ commentId: objectId });

const label = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(30, 'Labels can be at most 30 characters')
  .regex(/^[\p{L}\p{N} _-]+$/u, 'Labels may only contain letters, numbers, spaces, - and _');

const fields = {
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(200),
  description: z.string().trim().max(10_000).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assignee: z.union([objectId, z.null()]).optional(),
  startDate: optionalDate,
  dueDate: optionalDate,
  labels: z
    .array(label)
    .max(10, 'At most 10 labels')
    .optional()
    .transform((v) => (v ? [...new Set(v)] : v)),
};

const datesInOrder = (v: { startDate?: Date | null; dueDate?: Date | null }) => !(v.startDate && v.dueDate) || v.startDate <= v.dueDate;

export const createTaskSchema = z
  .strictObject(fields)
  .refine(datesInOrder, { path: ['dueDate'], message: 'Due date must be on or after the start date' });

export const updateTaskSchema = z
  .strictObject({ ...fields, title: fields.title.optional() })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update')
  .refine(datesInOrder, { path: ['dueDate'], message: 'Due date must be on or after the start date' });

export const moveTaskSchema = z.strictObject({
  status: z.enum(TASK_STATUSES),
  /** Task directly above the drop position (null = top of column). */
  prevTaskId: z.union([objectId, z.null()]).optional(),
  /** Task directly below the drop position (null = bottom of column). */
  nextTaskId: z.union([objectId, z.null()]).optional(),
});

export const listTasksQuery = z.object({
  q: searchString,
  status: csvList(z.enum(TASK_STATUSES), 4),
  priority: csvList(z.enum(TASK_PRIORITIES), 4),
  assignee: z.union([objectId, z.literal('me'), z.literal('unassigned')]).optional(),
  labels: csvList(label, 10),
  due: z.enum(['overdue', 'today', 'week', 'none']).optional(),
  dueFrom: z.iso.date().optional(),
  dueTo: z.iso.date().optional(),
  sort: z.enum(['updated', 'created', 'dueDate', 'priority', 'position']).default('updated'),
  order: z.enum(['asc', 'desc']).optional(),
  ...pagination,
  limit: z.coerce.number().int().min(1).max(500).default(20),
});

export const myTasksQuery = listTasksQuery.omit({ assignee: true }).extend({ workspaceId: objectId });

export const commentSchema = z.strictObject({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000, 'Comment is too long'),
});

export const listCommentsQuery = z.object({
  ...pagination,
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
