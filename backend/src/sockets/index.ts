import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { loadProjectForUser, loadWorkspaceForUser } from '../services/access.service.js';
import { verifyAccessToken } from '../services/token.service.js';
import type { AuthUser, PlatformRole } from '../types/index.js';
import { logger } from '../utils/logger.js';
import { realtime, rooms } from './realtime.js';

type Ack = (res: { ok: boolean; error?: string }) => void;

interface SocketData {
  user: AuthUser;
}

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server<Record<string, never>, Record<string, never>, Record<string, never>, SocketData>(httpServer, {
    cors: { origin: env.clientOrigins, credentials: true },
    path: '/socket.io',
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000, skipMiddlewares: false },
  });

  // Every connection must present a valid, current access token.
  io.use(async (socket, next) => {
    try {
      const token = (socket.handshake.auth as { token?: unknown })?.token;
      if (typeof token !== 'string' || !token) return next(new Error('UNAUTHORIZED'));
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub).select('+tokenVersion name email role isActive').lean();
      if (!user || user.tokenVersion !== payload.tv || !user.isActive) return next(new Error('UNAUTHORIZED'));
      socket.data.user = { id: String(user._id), _id: user._id, role: user.role as PlatformRole, email: user.email, name: user.name };
      next();
    } catch (err) {
      next(new Error((err as { code?: string }).code === 'TOKEN_EXPIRED' ? 'TOKEN_EXPIRED' : 'UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket.data as SocketData).user;
    void socket.join(rooms.user(user.id));

    const guarded = (kind: 'workspace' | 'project', action: 'join' | 'leave') => async (id: unknown, ack?: Ack) => {
      const reply = typeof ack === 'function' ? ack : () => undefined;
      if (typeof id !== 'string' || !Types.ObjectId.isValid(id)) return reply({ ok: false, error: 'INVALID_ID' });
      const room = kind === 'workspace' ? rooms.workspace(id) : rooms.project(id);
      if (action === 'leave') {
        await socket.leave(room);
        return reply({ ok: true });
      }
      try {
        // Authorization is re-checked against MongoDB on every join.
        if (kind === 'workspace') await loadWorkspaceForUser(id, user);
        else await loadProjectForUser(id, user);
        await socket.join(room);
        reply({ ok: true });
      } catch {
        reply({ ok: false, error: 'FORBIDDEN' });
      }
    };

    socket.on('workspace:join', guarded('workspace', 'join'));
    socket.on('workspace:leave', guarded('workspace', 'leave'));
    socket.on('project:join', guarded('project', 'join'));
    socket.on('project:leave', guarded('project', 'leave'));
    socket.on('error', (err) => logger.warn({ err, user: user.id }, 'Socket error'));
  });

  realtime.attach(io as unknown as Server);
  return io as unknown as Server;
}
