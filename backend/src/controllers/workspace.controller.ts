import type { Request, Response } from 'express';
import * as invitations from '../services/invitation.service.js';
import * as ws from '../services/workspace.service.js';
import { ok } from '../utils/http.js';

type P = Record<string, string>;
const p = (req: Request) => req.params as P;

export const list = async (req: Request, res: Response) => ok(res, await ws.listMyWorkspaces(req.user!));
export const create = async (req: Request, res: Response) => ok(res, await ws.createWorkspace(req.user!, req.body), 201);
export const get = async (req: Request, res: Response) => ok(res, await ws.getWorkspace(p(req).workspaceId!, req.user!));
export const update = async (req: Request, res: Response) => ok(res, await ws.updateWorkspace(p(req).workspaceId!, req.user!, req.body));
export const remove = async (req: Request, res: Response) => ok(res, await ws.deleteWorkspace(p(req).workspaceId!, req.user!));
export const uploadLogo = async (req: Request, res: Response) =>
  ok(res, await ws.setWorkspaceLogo(p(req).workspaceId!, req.user!, req.file!));
export const removeLogo = async (req: Request, res: Response) => ok(res, await ws.removeWorkspaceLogo(p(req).workspaceId!, req.user!));

export const listMembers = async (req: Request, res: Response) => {
  const { items, meta } = await ws.listMembers(p(req).workspaceId!, req.user!, req.query as never);
  return ok(res, items, 200, meta);
};
export const getMember = async (req: Request, res: Response) =>
  ok(res, await ws.getMemberProfile(p(req).workspaceId!, p(req).userId!, req.user!));
export const updateMember = async (req: Request, res: Response) =>
  ok(res, await ws.updateMemberRole(p(req).workspaceId!, p(req).userId!, req.user!, req.body.role));
export const removeMember = async (req: Request, res: Response) =>
  ok(res, await ws.removeMember(p(req).workspaceId!, p(req).userId!, req.user!));

export const listInvitations = async (req: Request, res: Response) =>
  ok(res, await invitations.listInvitations(p(req).workspaceId!, req.user!));
export const createInvitation = async (req: Request, res: Response) =>
  ok(res, await invitations.createInvitation(p(req).workspaceId!, req.user!, req.body), 201);
export const revokeInvitation = async (req: Request, res: Response) =>
  ok(res, await invitations.revokeInvitation(p(req).workspaceId!, p(req).invitationId!, req.user!));
