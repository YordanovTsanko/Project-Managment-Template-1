import type {
  Activity,
  Comment,
  DashboardData,
  Invitation,
  Notification,
  Project,
  ProjectStatus,
  PublicConfig,
  Task,
  TaskPriority,
  TaskStatus,
  User,
  UserRef,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from '@/types';
import { del, get, getPaged, patch, post, toParams, upload } from './api';

// API modules — UI components never call axios directly.

export const authApi = {
  login: (body: { email: string; password: string }) => post<{ user: User; accessToken: string }>('/auth/login', body),
  register: (body: { name: string; email: string; password: string }) => post<{ user: User; accessToken: string }>('/auth/register', body),
  logout: () => post<{ loggedOut: boolean }>('/auth/logout'),
  me: () => get<User>('/auth/me'),
  updateProfile: (body: { name?: string; jobTitle?: string; bio?: string }) => patch<User>('/auth/me', body),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    patch<{ user: User; accessToken: string }>('/auth/me/password', body),
  uploadAvatar: (file: File) => upload<User>('/auth/me/avatar', file),
  removeAvatar: () => del<User>('/auth/me/avatar'),
};

export const configApi = {
  get: () => get<PublicConfig>('/config'),
};

export const workspaceApi = {
  list: () => get<Workspace[]>('/workspaces'),
  get: (id: string) => get<Workspace>(`/workspaces/${id}`),
  create: (body: { name: string; description?: string; color?: string }) => post<Workspace>('/workspaces', body),
  update: (id: string, body: { name?: string; description?: string; color?: string }) => patch<Workspace>(`/workspaces/${id}`, body),
  remove: (id: string) => del<{ id: string }>(`/workspaces/${id}`),
  uploadLogo: (id: string, file: File) => upload<Workspace>(`/workspaces/${id}/logo`, file),
  removeLogo: (id: string) => del<Workspace>(`/workspaces/${id}/logo`),
  members: (id: string, params: { q?: string; role?: WorkspaceRole; page?: number; limit?: number }) =>
    getPaged<WorkspaceMember>(`/workspaces/${id}/members`, { params: toParams(params) }),
  member: (id: string, userId: string) =>
    get<{ user: User; role: WorkspaceRole; joinedAt: string; tasks: Task[] }>(`/workspaces/${id}/members/${userId}`),
  updateMemberRole: (id: string, userId: string, role: 'manager' | 'member') => patch(`/workspaces/${id}/members/${userId}`, { role }),
  removeMember: (id: string, userId: string) => del(`/workspaces/${id}/members/${userId}`),
  invitations: (id: string) => get<Invitation[]>(`/workspaces/${id}/invitations`),
  invite: (id: string, body: { email: string; role: 'manager' | 'member' }) =>
    post<{
      invitation: Invitation;
      delivery: { delivered: boolean; reason?: string };
      devInviteUrl?: string;
    }>(`/workspaces/${id}/invitations`, body),
  revokeInvitation: (id: string, invitationId: string) => del(`/workspaces/${id}/invitations/${invitationId}`),
};

export const invitationApi = {
  mine: () => get<Invitation[]>('/invitations'),
  preview: (token: string) =>
    get<{
      email: string;
      role: string;
      status: string;
      expired: boolean;
      expiresAt: string;
      workspace: { id: string; name: string; description: string; color: string; logo: { url: string } | null };
      invitedBy: { name: string };
    }>(`/invitations/token/${token}`),
  acceptToken: (token: string) => post<{ workspaceId: string; role: string; alreadyMember: boolean }>(`/invitations/token/${token}/accept`),
  accept: (id: string) => post<{ workspaceId: string }>(`/invitations/${id}/accept`),
  decline: (id: string) => post(`/invitations/${id}/decline`),
};

export interface ProjectInput {
  name?: string;
  description?: string;
  color?: string;
  status?: ProjectStatus;
  startDate?: string | null;
  dueDate?: string | null;
  memberIds?: string[];
}

export const projectApi = {
  list: (workspaceId: string, params: { q?: string; status?: string; archived?: string; sort?: string; page?: number; limit?: number }) =>
    getPaged<Project>(`/workspaces/${workspaceId}/projects`, { params: toParams(params) }),
  get: (id: string) => get<Project>(`/projects/${id}`),
  create: (workspaceId: string, body: ProjectInput) => post<Project>(`/workspaces/${workspaceId}/projects`, body),
  update: (id: string, body: ProjectInput) => patch<Project>(`/projects/${id}`, body),
  remove: (id: string) => del<{ id: string }>(`/projects/${id}`),
  archive: (id: string) => post<Project>(`/projects/${id}/archive`),
  unarchive: (id: string) => post<Project>(`/projects/${id}/unarchive`),
  addMember: (id: string, userId: string) => post<Project>(`/projects/${id}/members`, { userId }),
  removeMember: (id: string, userId: string) => del<Project>(`/projects/${id}/members/${userId}`),
  uploadCover: (id: string, file: File) => upload<Project>(`/projects/${id}/cover`, file),
  removeCover: (id: string) => del<Project>(`/projects/${id}/cover`),
  stats: (id: string) =>
    get<{
      byStatus: Partial<Record<TaskStatus, number>>;
      byPriority: Partial<Record<TaskPriority, number>>;
      workload: Array<{ user: { id: string; name: string; avatar: { url: string } | null }; open: number; done: number }>;
      overdue: number;
    }>(`/projects/${id}/stats`),
  activity: (id: string, params: { page?: number; limit?: number }) =>
    getPaged<Activity>(`/projects/${id}/activity`, { params: toParams(params) }),
};

export interface TaskFilters {
  q?: string;
  status?: TaskStatus[];
  priority?: TaskPriority[];
  assignee?: string;
  labels?: string[];
  due?: 'overdue' | 'today' | 'week' | 'none';
  dueFrom?: string;
  dueTo?: string;
  sort?: 'updated' | 'created' | 'dueDate' | 'priority' | 'position';
  order?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface TaskInput {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assignee?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  labels?: string[];
}

export const taskApi = {
  list: (projectId: string, filters: TaskFilters) => getPaged<Task>(`/projects/${projectId}/tasks`, { params: toParams({ ...filters }) }),
  mine: (workspaceId: string, filters: TaskFilters) => getPaged<Task>('/tasks/mine', { params: toParams({ ...filters, workspaceId }) }),
  get: (id: string) => get<Task>(`/tasks/${id}`),
  create: (projectId: string, body: TaskInput) => post<Task>(`/projects/${projectId}/tasks`, body),
  update: (id: string, body: TaskInput) => patch<Task>(`/tasks/${id}`, body),
  move: (id: string, body: { status: TaskStatus; prevTaskId: string | null; nextTaskId: string | null }) =>
    patch<Task>(`/tasks/${id}/move`, body),
  remove: (id: string) => del<{ id: string }>(`/tasks/${id}`),
  addAttachment: (id: string, file: File, onProgress?: (p: number) => void) => upload<Task>(`/tasks/${id}/attachments`, file, onProgress),
  removeAttachment: (id: string, attachmentId: string) => del<Task>(`/tasks/${id}/attachments/${attachmentId}`),
  comments: (id: string) => getPaged<Comment>(`/tasks/${id}/comments`, { params: { limit: '100' } }),
  addComment: (id: string, body: string) => post<Comment>(`/tasks/${id}/comments`, { body }),
  updateComment: (commentId: string, body: string) => patch<Comment>(`/comments/${commentId}`, { body }),
  deleteComment: (commentId: string) => del(`/comments/${commentId}`),
};

export const dashboardApi = {
  get: (workspaceId: string) => get<DashboardData>('/dashboard', { params: { workspaceId } }),
};

export const notificationApi = {
  list: (params: { unread?: boolean; page?: number; limit?: number }) =>
    getPaged<Notification>('/notifications', { params: toParams({ ...params, unread: params.unread ? 'true' : undefined }) }),
  unreadCount: () => get<{ unread: number }>('/notifications/unread-count'),
  markRead: (id: string) => patch<Notification>(`/notifications/${id}/read`),
  markAllRead: () => patch<{ updated: number }>('/notifications/read-all'),
};

export interface AdminStats {
  users: { total: number; active: number; disabled: number; newLast30Days: number; byRole: Record<string, number> };
  workspaces: number;
  projects: { active: number; archived: number };
  tasks: { total: number; completed: number };
}

export const adminApi = {
  stats: () => get<AdminStats>('/admin/stats'),
  users: (params: { q?: string; role?: string; status?: string; page?: number; limit?: number }) =>
    getPaged<User & { workspaceCount: number }>('/admin/users', { params: toParams(params) }),
  updateUser: (id: string, body: { role?: string; isActive?: boolean }) => patch<User>(`/admin/users/${id}`, body),
  workspaces: (params: { q?: string; page?: number; limit?: number }) =>
    getPaged<Workspace & { owner: UserRef; taskCount: number }>('/admin/workspaces', { params: toParams(params) }),
  projects: (params: { q?: string; page?: number; limit?: number }) =>
    getPaged<Project & { workspace: { id: string; name: string; color: string }; memberCount: number }>('/admin/projects', {
      params: toParams(params),
    }),
  settings: () =>
    get<{ allowRegistration: boolean; defaultUserRole: 'member' | 'project_manager'; announcement: string }>('/admin/settings'),
  updateSettings: (body: { allowRegistration?: boolean; defaultUserRole?: string; announcement?: string }) =>
    patch<{ allowRegistration: boolean; defaultUserRole: 'member' | 'project_manager'; announcement: string }>('/admin/settings', body),
};
