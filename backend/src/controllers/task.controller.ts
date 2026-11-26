import type { Request, Response } from 'express';
import * as tasks from '../services/task.service.js';
import { ok } from '../utils/http.js';

const p = (req: Request) => req.params as Record<string, string>;

export const mine = async (req: Request, res: Response) => {
  const q = req.query as unknown as tasks.TaskListQuery & { workspaceId: string };
  const { items, meta } = await tasks.listMyTasks(q.workspaceId, req.user!, q);
  return ok(res, items, 200, meta);
};
export const get = async (req: Request, res: Response) => ok(res, await tasks.getTask(p(req).taskId!, req.user!));
export const update = async (req: Request, res: Response) => ok(res, await tasks.updateTask(p(req).taskId!, req.user!, req.body));
export const move = async (req: Request, res: Response) => ok(res, await tasks.moveTask(p(req).taskId!, req.user!, req.body));
export const remove = async (req: Request, res: Response) => ok(res, await tasks.deleteTask(p(req).taskId!, req.user!));
export const addAttachment = async (req: Request, res: Response) =>
  ok(res, await tasks.addAttachment(p(req).taskId!, req.user!, req.file!), 201);
export const removeAttachment = async (req: Request, res: Response) =>
  ok(res, await tasks.removeAttachment(p(req).taskId!, p(req).attachmentId!, req.user!));

export const listComments = async (req: Request, res: Response) => {
  const { items, meta } = await tasks.listComments(p(req).taskId!, req.user!, req.query as never);
  return ok(res, items, 200, meta);
};
export const addComment = async (req: Request, res: Response) =>
  ok(res, await tasks.addComment(p(req).taskId!, req.user!, req.body.body), 201);
export const updateComment = async (req: Request, res: Response) =>
  ok(res, await tasks.updateComment(p(req).commentId!, req.user!, req.body.body));
export const deleteComment = async (req: Request, res: Response) => ok(res, await tasks.deleteComment(p(req).commentId!, req.user!));
