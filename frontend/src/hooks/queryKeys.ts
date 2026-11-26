import type { TaskFilters } from '@/services/endpoints';

export const qk = {
  config: ['config'] as const,
  workspaces: ['workspaces'] as const,
  members: (wsId: string, params?: unknown) => ['members', wsId, params] as const,
  member: (wsId: string, userId: string) => ['members', wsId, 'profile', userId] as const,
  invitations: (wsId: string) => ['invitations', wsId] as const,
  myInvitations: ['myInvitations'] as const,
  projects: (wsId: string, params?: unknown) => ['projects', wsId, params] as const,
  project: (id: string) => ['project', id] as const,
  projectStats: (id: string) => ['projectStats', id] as const,
  activity: (projectId: string, page?: number) => ['activity', projectId, page] as const,
  tasks: (projectId: string, filters?: TaskFilters) => ['tasks', projectId, filters] as const,
  board: (projectId: string, filters?: unknown) => (filters ? (['board', projectId, filters] as const) : (['board', projectId] as const)),
  myTasks: (wsId: string, filters?: TaskFilters) => ['myTasks', wsId, filters] as const,
  task: (id: string) => ['task', id] as const,
  comments: (taskId: string) => ['comments', taskId] as const,
  dashboard: (wsId: string) => ['dashboard', wsId] as const,
  notifications: (params?: unknown) => ['notifications', params] as const,
  unread: ['unread'] as const,
};
