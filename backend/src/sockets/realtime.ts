import type { Server } from 'socket.io';

/**
 * Thin wrapper around the Socket.IO server so services can emit events without
 * importing the HTTP layer. When no server is attached (e.g. in unit tests or
 * the seed script) every call is a safe no-op.
 */
let io: Server | null = null;

export const rooms = {
  user: (id: unknown) => `user:${String(id)}`,
  workspace: (id: unknown) => `workspace:${String(id)}`,
  project: (id: unknown) => `project:${String(id)}`,
};

export const realtime = {
  attach(server: Server | null) {
    io = server;
  },
  get server() {
    return io;
  },
  toUser(userId: unknown, event: string, payload: unknown) {
    io?.to(rooms.user(userId)).emit(event, payload);
  },
  toProject(projectId: unknown, event: string, payload: unknown) {
    io?.to(rooms.project(projectId)).emit(event, payload);
  },
  /** Workspace rooms only receive content-free signals; clients refetch through authorized REST calls. */
  toWorkspace(workspaceId: unknown, event: string, payload: unknown) {
    io?.to(rooms.workspace(workspaceId)).emit(event, payload);
  },
  /** Remove a user's live sockets from a room after their access is revoked. */
  revoke(userId: unknown, room: string) {
    io?.in(rooms.user(userId)).socketsLeave(room);
  },
  disconnectUser(userId: unknown) {
    io?.in(rooms.user(userId)).disconnectSockets(true);
  },
};
