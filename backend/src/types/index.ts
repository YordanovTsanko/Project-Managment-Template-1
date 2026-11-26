import type { Types } from 'mongoose';

export const PLATFORM_ROLES = ['admin', 'project_manager', 'member'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const WORKSPACE_ROLES = ['owner', 'manager', 'member'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];
/** Roles that can be granted through invitations or role changes (ownership is transferred, never assigned). */
export const ASSIGNABLE_WORKSPACE_ROLES = ['manager', 'member'] as const;

export const TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const PRIORITY_RANK: Record<TaskPriority, number> = { low: 0, medium: 1, high: 2, urgent: 3 };

export const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const ACTIVITY_TYPES = [
  'workspace.created',
  'workspace.updated',
  'project.created',
  'project.updated',
  'project.archived',
  'project.unarchived',
  'project.member_added',
  'project.member_removed',
  'task.created',
  'task.updated',
  'task.assigned',
  'task.status_changed',
  'task.completed',
  'task.deleted',
  'task.attachment_added',
  'comment.added',
  'member.invited',
  'member.joined',
  'member.removed',
  'member.role_changed',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const NOTIFICATION_TYPES = [
  'task.assigned',
  'task.updated',
  'task.due_soon',
  'comment.added',
  'workspace.invitation',
  'member.joined',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface AuthUser {
  id: string;
  _id: Types.ObjectId;
  role: PlatformRole;
  email: string;
  name: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      workspaceRole?: WorkspaceRole;
    }
  }
}
