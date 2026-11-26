import type { Request, Response } from 'express';
import * as projects from '../services/project.service.js';
import * as tasks from '../services/task.service.js';
import { ok } from '../utils/http.js';

const p = (req: Request) => req.params as Record<string, string>;

export const list = async (req: Request, res: Response) => {
  const { items, meta } = await projects.listProjects(p(req).workspaceId!, req.user!, req.query as never);
  return ok(res, items, 200, meta);
};
export const create = async (req: Request, res: Response) =>
  ok(res, await projects.createProject(p(req).workspaceId!, req.user!, req.body), 201);
export const get = async (req: Request, res: Response) => ok(res, await projects.getProject(p(req).projectId!, req.user!));
export const update = async (req: Request, res: Response) => ok(res, await projects.updateProject(p(req).projectId!, req.user!, req.body));
export const remove = async (req: Request, res: Response) => ok(res, await projects.deleteProject(p(req).projectId!, req.user!));
export const archive = async (req: Request, res: Response) => ok(res, await projects.setArchived(p(req).projectId!, req.user!, true));
export const unarchive = async (req: Request, res: Response) => ok(res, await projects.setArchived(p(req).projectId!, req.user!, false));
export const addMember = async (req: Request, res: Response) =>
  ok(res, await projects.addProjectMember(p(req).projectId!, req.user!, req.body.userId));
export const removeMember = async (req: Request, res: Response) =>
  ok(res, await projects.removeProjectMember(p(req).projectId!, req.user!, p(req).userId!));
export const uploadCover = async (req: Request, res: Response) =>
  ok(res, await projects.setProjectCover(p(req).projectId!, req.user!, req.file!));
export const removeCover = async (req: Request, res: Response) => ok(res, await projects.removeProjectCover(p(req).projectId!, req.user!));
export const stats = async (req: Request, res: Response) => ok(res, await projects.projectStats(p(req).projectId!, req.user!));
export const activity = async (req: Request, res: Response) => {
  const { items, meta } = await projects.listProjectActivity(p(req).projectId!, req.user!, req.query as never);
  return ok(res, items, 200, meta);
};

export const listTasks = async (req: Request, res: Response) => {
  const { items, meta } = await tasks.listProjectTasks(p(req).projectId!, req.user!, req.query as never);
  return ok(res, items, 200, meta);
};
export const createTask = async (req: Request, res: Response) =>
  ok(res, await tasks.createTask(p(req).projectId!, req.user!, req.body), 201);
