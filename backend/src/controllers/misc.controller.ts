import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { dbState } from '../config/db.js';
import { getPlatformSettings, Notification, PUBLIC_USER_FIELDS } from '../models/index.js';
import * as admin from '../services/admin.service.js';
import { workspaceDashboard } from '../services/dashboard.service.js';
import { uploadsEnabled } from '../services/storage.service.js';
import { notFound } from '../utils/errors.js';
import { ok, pageMeta } from '../utils/http.js';

const startedAt = Date.now();

/** Real status: reports the live MongoDB connection state and returns 503 when the database is unavailable. */
export const health = async (_req: Request, res: Response) => {
  const db = dbState();
  const healthy = db === 'connected';
  res.status(healthy ? 200 : 503).json({
    success: healthy,
    data: {
      status: healthy ? 'ok' : 'degraded',
      database: db,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      timestamp: new Date().toISOString(),
    },
  });
};

export const publicConfig = async (_req: Request, res: Response) => {
  const s = await getPlatformSettings();
  return ok(res, {
    uploadsEnabled: uploadsEnabled(),
    emailEnabled: env.smtpEnabled,
    allowRegistration: s?.allowRegistration ?? true,
    announcement: s?.announcement ?? '',
  });
};

export const dashboard = async (req: Request, res: Response) =>
  ok(res, await workspaceDashboard((req.query as { workspaceId: string }).workspaceId, req.user!));

// ---------------------------------------------------------- notifications

export const listNotifications = async (req: Request, res: Response) => {
  const q = req.query as unknown as { unread?: 'true' | 'false'; page: number; limit: number };
  const filter: Record<string, unknown> = { user: req.user!._id };
  if (q.unread === 'true') filter.readAt = null;
  const [items, total, unread] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .populate({ path: 'actor', select: PUBLIC_USER_FIELDS }),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user!._id, readAt: null }),
  ]);
  return ok(res, items, 200, { ...pageMeta(q.page, q.limit, total), unread });
};

export const unreadCount = async (req: Request, res: Response) =>
  ok(res, { unread: await Notification.countDocuments({ user: req.user!._id, readAt: null }) });

export const markRead = async (req: Request, res: Response) => {
  const n = await Notification.findOneAndUpdate(
    { _id: (req.params as Record<string, string>).notificationId, user: req.user!._id },
    { $set: { readAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!n) throw notFound('Notification');
  return ok(res, n);
};

export const markAllRead = async (req: Request, res: Response) => {
  const r = await Notification.updateMany({ user: req.user!._id, readAt: null }, { $set: { readAt: new Date() } });
  return ok(res, { updated: r.modifiedCount });
};

// ------------------------------------------------------------------ admin

export const adminStats = async (_req: Request, res: Response) => ok(res, await admin.platformStats());
export const adminUsers = async (req: Request, res: Response) => {
  const { items, meta } = await admin.listUsers(req.query as never);
  return ok(res, items, 200, meta);
};
export const adminUpdateUser = async (req: Request, res: Response) =>
  ok(res, await admin.updateUser(req.user!, (req.params as Record<string, string>).userId!, req.body));
export const adminWorkspaces = async (req: Request, res: Response) => {
  const { items, meta } = await admin.listWorkspaces(req.query as never);
  return ok(res, items, 200, meta);
};
export const adminProjects = async (req: Request, res: Response) => {
  const { items, meta } = await admin.listProjects(req.query as never);
  return ok(res, items, 200, meta);
};
export const getSettings = async (_req: Request, res: Response) => ok(res, await admin.getSettings());
export const updateSettings = async (req: Request, res: Response) => ok(res, await admin.updateSettings(req.body));
