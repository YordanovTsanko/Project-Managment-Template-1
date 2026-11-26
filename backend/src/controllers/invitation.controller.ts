import type { Request, Response } from 'express';
import * as invitations from '../services/invitation.service.js';
import { ok } from '../utils/http.js';

const p = (req: Request) => req.params as Record<string, string>;

export const mine = async (req: Request, res: Response) => ok(res, await invitations.myInvitations(req.user!));
export const preview = async (req: Request, res: Response) => ok(res, await invitations.previewInvitation(p(req).token!));
export const acceptToken = async (req: Request, res: Response) => ok(res, await invitations.acceptByToken(p(req).token!, req.user!));
export const acceptId = async (req: Request, res: Response) => ok(res, await invitations.acceptById(p(req).invitationId!, req.user!));
export const declineId = async (req: Request, res: Response) => ok(res, await invitations.declineById(p(req).invitationId!, req.user!));
