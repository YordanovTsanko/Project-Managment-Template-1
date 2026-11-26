import { Types } from 'mongoose';
import { Project, Task, Workspace } from '../models/index.js';
import type { ProjectDoc } from '../models/Project.js';
import type { TaskDoc } from '../models/Task.js';
import type { WorkspaceDoc } from '../models/Workspace.js';
import type { AuthUser, WorkspaceRole } from '../types/index.js';
import { forbidden, notFound } from '../utils/errors.js';

export const isManagerRole = (role: WorkspaceRole | null | undefined) => role === 'owner' || role === 'manager';

export function memberRole(workspace: Pick<WorkspaceDoc, 'members'>, userId: string): WorkspaceRole | null {
  const m = workspace.members.find((x) => String(x.user) === userId);
  return (m?.role as WorkspaceRole | undefined) ?? null;
}

function assertObjectId(id: string, resource: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound(resource);
}

/**
 * Loads a workspace the user belongs to. Non-members get 404 (not 403) so that
 * the existence of other tenants' workspaces is never revealed.
 */
export async function loadWorkspaceForUser(workspaceId: string, user: AuthUser, opts: { manager?: boolean; owner?: boolean } = {}) {
  assertObjectId(workspaceId, 'Workspace');
  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) throw notFound('Workspace');
  const role = memberRole(workspace, user.id);
  if (!role) throw notFound('Workspace');
  if (opts.owner && role !== 'owner') throw forbidden('Only the workspace owner can do this');
  if (opts.manager && !isManagerRole(role)) throw forbidden('Only workspace owners and managers can do this');
  return { workspace, role };
}

export function canViewProject(project: Pick<ProjectDoc, 'members'>, role: WorkspaceRole, userId: string) {
  return isManagerRole(role) || project.members.some((m) => String(m) === userId);
}

export async function loadProjectForUser(projectId: string, user: AuthUser, opts: { manager?: boolean } = {}) {
  assertObjectId(projectId, 'Project');
  const project = await Project.findById(projectId);
  if (!project) throw notFound('Project');
  const workspace = await Workspace.findById(project.workspace).select('members owner name');
  const role = workspace ? memberRole(workspace, user.id) : null;
  if (!workspace || !role || !canViewProject(project, role, user.id)) throw notFound('Project');
  if (opts.manager && !isManagerRole(role)) throw forbidden('Only workspace owners and managers can do this');
  return { project, workspace, role };
}

export async function loadTaskForUser(taskId: string, user: AuthUser) {
  assertObjectId(taskId, 'Task');
  const task = await Task.findById(taskId);
  if (!task) throw notFound('Task');
  const { project, workspace, role } = await loadProjectForUser(String(task.project), user).catch(() => {
    throw notFound('Task');
  });
  return { task, project, workspace, role };
}

/** Returns the id of a ref that may or may not be populated. */
export function idOf(ref: unknown): string | null {
  if (!ref) return null;
  if (typeof ref === 'object' && ref !== null && '_id' in ref) return String((ref as { _id: unknown })._id);
  return String(ref);
}

/** Fields a plain workspace member may change on a task. */
export function allowedTaskFieldsFor(task: TaskDoc, role: WorkspaceRole, userId: string): Set<string> | 'all' {
  if (isManagerRole(role)) return 'all';
  const fields = new Set<string>(['status']);
  const involved = idOf(task.assignee) === userId || idOf(task.creator) === userId;
  if (involved) ['title', 'description', 'labels', 'startDate'].forEach((f) => fields.add(f));
  return fields;
}

/** IDs of projects within a workspace the user can see (used for dashboard/search scoping). */
export async function visibleProjectIds(workspaceId: Types.ObjectId | string, role: WorkspaceRole, userId: string) {
  const filter: Record<string, unknown> = { workspace: workspaceId };
  if (!isManagerRole(role)) filter.members = new Types.ObjectId(userId);
  const projects = await Project.find(filter).select('_id').lean();
  return projects.map((p) => p._id);
}
