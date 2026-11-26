export type PlatformRole = 'admin' | 'project_manager' | 'member';
export type WorkspaceRole = 'owner' | 'manager' | 'member';
export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PageMeta & Record<string, unknown>;
}

export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details?: Array<{ path: string; message: string }> };
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paged<T> {
  items: T[];
  meta: PageMeta & Record<string, unknown>;
}

export interface UserRef {
  id: string;
  name: string;
  email: string;
  avatar: { url: string } | null;
  jobTitle?: string;
  role?: PlatformRole;
  isActive?: boolean;
}

export interface User extends UserRef {
  role: PlatformRole;
  isActive: boolean;
  bio: string;
  jobTitle: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  color: string;
  logo: { url: string } | null;
  owner: string | UserRef;
  memberCount: number;
  projectCount: number;
  myRole: WorkspaceRole;
  createdAt: string;
}

export interface WorkspaceMember {
  user: UserRef;
  role: WorkspaceRole;
  joinedAt: string;
  openTasks: number;
  completedTasks: number;
}

export interface Invitation {
  id: string;
  email: string;
  role: 'manager' | 'member';
  status: 'pending' | 'accepted' | 'revoked';
  expiresAt: string;
  expired?: boolean;
  invitedBy: UserRef | { id: string; name: string; avatar: { url: string } | null };
  workspace: string | Pick<Workspace, 'id' | 'name' | 'color' | 'logo' | 'description'>;
  createdAt: string;
}

export interface TaskStats {
  total: number;
  done: number;
  overdue: number;
  progress: number;
}

export interface Project {
  id: string;
  workspace: string;
  name: string;
  description: string;
  color: string;
  coverImage: { url: string } | null;
  owner: UserRef;
  members: UserRef[];
  status: ProjectStatus;
  startDate: string | null;
  dueDate: string | null;
  archived: boolean;
  archivedAt?: string;
  progress: number;
  taskStats: TaskStats;
  canManage: boolean;
  myRole?: WorkspaceRole;
  workspaceName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  url: string;
  name: string;
  size: number;
  mimeType: string;
  resourceType: 'image' | 'raw';
  uploadedBy: { id: string; name: string } | string;
  uploadedAt: string;
}

export interface Task {
  id: string;
  workspace: string;
  project: string | { id: string; name: string; color: string };
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: UserRef | null;
  creator: UserRef;
  startDate: string | null;
  dueDate: string | null;
  labels: string[];
  position: number;
  attachments: Attachment[];
  commentCount: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  permissions?: { editableFields: 'all' | string[]; canDelete: boolean; canManage: boolean };
}

export interface Comment {
  id: string;
  task: string;
  author: UserRef;
  body: string;
  editedAt: string | null;
  createdAt: string;
}

export interface Activity {
  id: string;
  type: string;
  message: string;
  actor: UserRef;
  project?: { id: string; name: string; color: string } | string | null;
  task?: string | null;
  createdAt: string;
}

export interface Notification {
  id: string;
  type: 'task.assigned' | 'task.updated' | 'task.due_soon' | 'comment.added' | 'workspace.invitation' | 'member.joined';
  title: string;
  message: string;
  link: string | null;
  actor: UserRef | null;
  readAt: string | null;
  createdAt: string;
}

export interface DashboardData {
  projects: { total: number; active: number; completed: number; archived: number };
  tasks: {
    total: number;
    completed: number;
    overdue: number;
    assignedToMe: number;
    assignedToMeOpen: number;
    byStatus: Record<TaskStatus, number>;
    byPriority: Partial<Record<TaskPriority, number>>;
  };
  trend: Array<{ date: string; completed: number; created: number }>;
  projectProgress: Array<{ id: string; name: string; color: string; status: ProjectStatus; dueDate: string | null } & TaskStats>;
  upcomingDeadlines: Task[];
  recentActivity: Activity[];
}

export interface PublicConfig {
  uploadsEnabled: boolean;
  emailEnabled: boolean;
  allowRegistration: boolean;
  announcement: string;
}
