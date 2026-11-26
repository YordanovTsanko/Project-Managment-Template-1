import { z } from 'zod';
import { PROJECT_STATUSES } from '../types/index.js';
import { hexColor, objectId, optionalDate, pagination, searchString } from './common.js';

export const projectIdParams = z.object({ projectId: objectId });
export const projectMemberParams = z.object({ projectId: objectId, userId: objectId });

const base = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  description: z.string().trim().max(2000).optional(),
  color: hexColor.optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  startDate: optionalDate,
  dueDate: optionalDate,
};

const datesInOrder = (v: { startDate?: Date | null; dueDate?: Date | null }) => !(v.startDate && v.dueDate) || v.startDate <= v.dueDate;

export const createProjectSchema = z
  .strictObject({ ...base, memberIds: z.array(objectId).max(200).optional() })
  .refine(datesInOrder, { path: ['dueDate'], message: 'Due date must be on or after the start date' });

export const updateProjectSchema = z
  .strictObject({ ...base, name: base.name.optional() })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update')
  .refine(datesInOrder, { path: ['dueDate'], message: 'Due date must be on or after the start date' });

export const listProjectsQuery = z.object({
  q: searchString,
  status: z.enum(PROJECT_STATUSES).optional(),
  archived: z.enum(['true', 'false', 'all']).default('false'),
  sort: z.enum(['updated', 'created', 'name', 'dueDate']).default('updated'),
  ...pagination,
});

export const addProjectMemberSchema = z.strictObject({ userId: objectId });

export const activityQuery = z.object({
  ...pagination,
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
