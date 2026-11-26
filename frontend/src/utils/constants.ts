import type { ProjectStatus, TaskPriority, TaskStatus, WorkspaceRole, PlatformRole } from '@/types';

export const STATUSES: Array<{ value: TaskStatus; label: string }> = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'in_review', label: 'In Review' },
  { value: 'done', label: 'Done' },
];
export const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.value, s.label])) as Record<TaskStatus, string>;

export const PRIORITIES: Array<{ value: TaskPriority; label: string }> = [
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];
export const PRIORITY_LABEL = Object.fromEntries(PRIORITIES.map((p) => [p.value, p.label])) as Record<TaskPriority, string>;

export const PROJECT_STATUSES: Array<{ value: ProjectStatus; label: string; tone: string }> = [
  { value: 'planning', label: 'Planning', tone: 'info' },
  { value: 'active', label: 'Active', tone: 'primary' },
  { value: 'on_hold', label: 'On hold', tone: 'warning' },
  { value: 'completed', label: 'Completed', tone: 'success' },
];
export const PROJECT_STATUS = Object.fromEntries(PROJECT_STATUSES.map((p) => [p.value, p])) as Record<
  ProjectStatus,
  (typeof PROJECT_STATUSES)[number]
>;

export const WORKSPACE_ROLE_LABEL: Record<WorkspaceRole, string> = { owner: 'Owner', manager: 'Manager', member: 'Member' };
export const PLATFORM_ROLE_LABEL: Record<PlatformRole, string> = { admin: 'Admin', project_manager: 'Project Manager', member: 'Member' };

export const COLORS = ['#5b5bd6', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#64748b'];

export const isManager = (role?: WorkspaceRole | null) => role === 'owner' || role === 'manager';
