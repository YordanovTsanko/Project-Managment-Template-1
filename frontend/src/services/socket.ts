import { io, type Socket } from 'socket.io-client';
import { API_BASE, refreshAccessToken, tokenStore } from './api';

let socket: Socket | null = null;
const joinedProjects = new Map<string, number>();
let joinedWorkspace: string | null = null;

/**
 * One authenticated socket per tab. The `auth` callback runs on every
 * (re)connection attempt, so reconnects always present the latest token.
 */
export function connectSocket(): Socket {
  if (socket) return socket;
  socket = io(API_BASE || undefined, {
    path: '/socket.io',
    withCredentials: true,
    transports: ['websocket', 'polling'],
    auth: (cb) => cb({ token: tokenStore.get() }),
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10_000,
  });

  socket.on('connect_error', async (err) => {
    if (err.message === 'TOKEN_EXPIRED' || err.message === 'UNAUTHORIZED') {
      // Socket.IO stops auto-reconnecting after a middleware rejection; refresh and retry once.
      const token = await refreshAccessToken();
      if (token && socket && !socket.connected) socket.connect();
    }
  });

  // Rooms are re-joined (and re-authorized server-side) after every reconnect.
  socket.on('connect', () => {
    if (joinedWorkspace) socket?.emit('workspace:join', joinedWorkspace);
    for (const id of joinedProjects.keys()) socket?.emit('project:join', id);
  });
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  joinedProjects.clear();
  joinedWorkspace = null;
}

export const getSocket = () => socket;

export function joinWorkspace(id: string | null) {
  if (joinedWorkspace && joinedWorkspace !== id) socket?.emit('workspace:leave', joinedWorkspace);
  joinedWorkspace = id;
  if (id && socket?.connected) socket.emit('workspace:join', id);
}

/** Reference-counted so two components watching the same project share one room membership. */
export function joinProject(id: string) {
  const n = joinedProjects.get(id) ?? 0;
  joinedProjects.set(id, n + 1);
  if (n === 0 && socket?.connected) socket.emit('project:join', id);
  return () => {
    const left = (joinedProjects.get(id) ?? 1) - 1;
    if (left <= 0) {
      joinedProjects.delete(id);
      socket?.emit('project:leave', id);
    } else joinedProjects.set(id, left);
  };
}
