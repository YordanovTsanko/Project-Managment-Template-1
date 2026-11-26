import { z } from 'zod';
import { PLATFORM_ROLES } from '../types/index.js';
import { objectId, pagination, searchString } from './common.js';

export const notificationIdParams = z.object({ notificationId: objectId });
export const listNotificationsQuery = z.object({
  unread: z.enum(['true', 'false']).optional(),
  ...pagination,
});

export const dashboardQuery = z.object({ workspaceId: objectId });

export const adminUsersQuery = z.object({
  q: searchString,
  role: z.enum(PLATFORM_ROLES).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  ...pagination,
});
export const adminListQuery = z.object({ q: searchString, ...pagination });
export const adminUserParams = z.object({ userId: objectId });
export const adminUpdateUserSchema = z
  .strictObject({ role: z.enum(PLATFORM_ROLES).optional(), isActive: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export const settingsSchema = z
  .strictObject({
    allowRegistration: z.boolean().optional(),
    defaultUserRole: z.enum(['member', 'project_manager']).optional(),
    announcement: z.string().trim().max(280).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
