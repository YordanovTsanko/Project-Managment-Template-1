import type { CookieOptions, Request, Response } from 'express';
import { env } from '../config/env.js';
import * as auth from '../services/auth.service.js';
import { ok } from '../utils/http.js';

export const REFRESH_COOKIE = 'planora_rt';

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: env.COOKIE_SAMESITE,
  path: '/api/auth',
  maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
});

function sendSession(res: Response, status: number, s: { user: { toJSON(): unknown }; accessToken: string; refreshToken: string }) {
  res.cookie(REFRESH_COOKIE, s.refreshToken, cookieOptions());
  return ok(res, { user: s.user.toJSON(), accessToken: s.accessToken }, status);
}

export const register = async (req: Request, res: Response) => sendSession(res, 201, await auth.register(req.body));
export const login = async (req: Request, res: Response) => sendSession(res, 200, await auth.login(req.body));

export const refresh = async (req: Request, res: Response) => {
  try {
    return sendSession(res, 200, await auth.refresh(req.cookies?.[REFRESH_COOKIE]));
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, { ...cookieOptions(), maxAge: undefined });
    throw err;
  }
};

export const logout = async (_req: Request, res: Response) => {
  res.clearCookie(REFRESH_COOKIE, { ...cookieOptions(), maxAge: undefined });
  return ok(res, { loggedOut: true });
};

export const me = async (req: Request, res: Response) => ok(res, (await auth.getMe(req.user!.id)).toJSON());
export const updateProfile = async (req: Request, res: Response) => ok(res, (await auth.updateProfile(req.user!.id, req.body)).toJSON());
export const changePassword = async (req: Request, res: Response) =>
  sendSession(res, 200, await auth.changePassword(req.user!.id, req.body));
export const uploadAvatar = async (req: Request, res: Response) => ok(res, (await auth.updateAvatar(req.user!.id, req.file!)).toJSON());
export const removeAvatar = async (req: Request, res: Response) => ok(res, (await auth.removeAvatar(req.user!.id)).toJSON());
