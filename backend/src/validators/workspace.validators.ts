import { z } from 'zod';
import { ASSIGNABLE_WORKSPACE_ROLES } from '../types/index.js';
import { hexColor, objectId, pagination, searchString } from './common.js';

export const workspaceIdParams = z.object({ workspaceId: objectId });
export const memberParams = z.object({ workspaceId: objectId, userId: objectId });
export const invitationParams = z.object({ workspaceId: objectId, invitationId: objectId });

export const createWorkspaceSchema = z.strictObject({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  description: z.string().trim().max(500).optional().default(''),
  color: hexColor.optional(),
});

export const updateWorkspaceSchema = createWorkspaceSchema.partial().refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const listMembersQuery = z.object({
  q: searchString,
  role: z.enum(['owner', 'manager', 'member']).optional(),
  ...pagination,
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const updateMemberRoleSchema = z.strictObject({ role: z.enum(ASSIGNABLE_WORKSPACE_ROLES) });

export const createInvitationSchema = z.strictObject({
  email: z.email('Enter a valid email address').trim().toLowerCase().max(254),
  role: z.enum(ASSIGNABLE_WORKSPACE_ROLES).default('member'),
});

export const tokenParams = z.object({
  token: z
    .string()
    .min(20)
    .max(200)
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid token'),
});
