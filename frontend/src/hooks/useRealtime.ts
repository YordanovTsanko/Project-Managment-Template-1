import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useWorkspace } from '@/context/WorkspaceContext';
import { getSocket, joinProject } from '@/services/socket';
import { tokenStore } from '@/services/api';
import type { Notification, Paged, Task } from '@/types';
import { qk } from './queryKeys';

function useSocketEvent<T>(event: string, handler: (payload: T) => void, deps: unknown[] = []) {
  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    s.on(event, handler);
    return () => {
      s.off(event, handler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, ...deps]);
}

/** Live connection state for the UI indicator. */
export function useSocketStatus() {
  const [connected, setConnected] = useState(() => getSocket()?.connected ?? false);
  useEffect(() => {
    let s = getSocket();
    const on = () => setConnected(true);
    const off = () => setConnected(false);
    const attach = () => {
      s?.on('connect', on);
      s?.on('disconnect', off);
      setConnected(s?.connected ?? false);
    };
    attach();
    // The socket is created after login; pick it up when the token appears.
    const unsub = tokenStore.subscribe(() => {
      s?.off('connect', on);
      s?.off('disconnect', off);
      s = getSocket();
      attach();
    });
    return () => {
      unsub();
      s?.off('connect', on);
      s?.off('disconnect', off);
    };
  }, []);
  return connected;
}

/** App-wide realtime: notifications and workspace-level signals. */
export function useGlobalRealtime() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { currentId } = useWorkspace();

  useSocketEvent<Notification>(
    'notification:new',
    (n) => {
      qc.setQueryData<{ unread: number }>(qk.unread, (old) => ({ unread: (old?.unread ?? 0) + 1 }));
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      if (n.type === 'workspace.invitation') void qc.invalidateQueries({ queryKey: qk.myInvitations });
      toast(n.title, {
        description: n.message || undefined,
        action: n.link ? { label: 'Open', onClick: () => navigate(n.link!) } : undefined,
      });
    },
    [navigate],
  );

  useSocketEvent<{ workspaceId: string }>('projects:changed', ({ workspaceId }) => {
    void qc.invalidateQueries({ queryKey: ['projects', workspaceId] });
    void qc.invalidateQueries({ queryKey: ['dashboard', workspaceId] });
    void qc.invalidateQueries({ queryKey: ['workspaces'] });
  });
  useSocketEvent<{ workspaceId: string }>('members:changed', ({ workspaceId }) => {
    void qc.invalidateQueries({ queryKey: ['members', workspaceId] });
    void qc.invalidateQueries({ queryKey: ['workspaces'] });
  });
  useSocketEvent<{ workspaceId: string }>('workspace:updated', () => {
    void qc.invalidateQueries({ queryKey: ['workspaces'] });
  });
  useSocketEvent<{ workspaceId: string }>(
    'workspace:removed',
    ({ workspaceId }) => {
      void qc.invalidateQueries({ queryKey: ['workspaces'] });
      if (workspaceId === currentId) {
        toast.warning('You no longer have access to this workspace.');
        navigate('/');
      }
    },
    [currentId, navigate],
  );
  useSocketEvent<{ workspaceId: string }>(
    'workspace:deleted',
    ({ workspaceId }) => {
      void qc.invalidateQueries({ queryKey: ['workspaces'] });
      if (workspaceId === currentId) navigate('/');
    },
    [currentId, navigate],
  );
  useSocketEvent(
    'activity:new',
    () => {
      if (currentId) void qc.invalidateQueries({ queryKey: ['dashboard', currentId] });
    },
    [currentId],
  );
}

function upsertTask(qc: QueryClient, projectId: string, task: Task) {
  qc.setQueriesData<Paged<Task>>({ queryKey: qk.board(projectId) }, (old) => {
    if (!old) return old;
    const exists = old.items.some((t) => t.id === task.id);
    const items = exists ? old.items.map((t) => (t.id === task.id ? { ...t, ...task } : t)) : [...old.items, task];
    return { ...old, items: items.sort((a, b) => a.position - b.position) };
  });
}

/** Project room subscription: keeps board, lists, task details, comments and activity live. */
export function useProjectRealtime(projectId: string | undefined, onProjectDeleted?: () => void) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!projectId) return;
    return joinProject(projectId);
  }, [projectId]);

  const touchProject = () => {
    void qc.invalidateQueries({ queryKey: ['tasks', projectId] });
    void qc.invalidateQueries({ queryKey: qk.project(projectId!) });
    void qc.invalidateQueries({ queryKey: ['projectStats', projectId] });
  };

  useSocketEvent<Task>(
    'task:created',
    (task) => {
      if (String(task.project) !== projectId) return;
      upsertTask(qc, projectId, task);
      touchProject();
    },
    [projectId],
  );
  useSocketEvent<Task>(
    'task:updated',
    (task) => {
      if (String(task.project) !== projectId) return;
      upsertTask(qc, projectId, task);
      qc.setQueryData<Task>(qk.task(task.id), (old) => (old ? { ...old, ...task, permissions: old.permissions } : old));
      touchProject();
    },
    [projectId],
  );
  useSocketEvent<{ id: string; project: string }>(
    'task:deleted',
    ({ id, project }) => {
      if (project !== projectId) return;
      qc.setQueriesData<Paged<Task>>({ queryKey: qk.board(projectId) }, (old) =>
        old ? { ...old, items: old.items.filter((t) => t.id !== id) } : old,
      );
      qc.removeQueries({ queryKey: qk.task(id) });
      touchProject();
    },
    [projectId],
  );
  useSocketEvent(
    'tasks:refresh',
    () => {
      void qc.invalidateQueries({ queryKey: qk.board(projectId!) });
      touchProject();
    },
    [projectId],
  );
  useSocketEvent<{ taskId: string }>(
    'comment:created',
    ({ taskId }) => {
      void qc.invalidateQueries({ queryKey: qk.comments(taskId) });
      void qc.invalidateQueries({ queryKey: qk.board(projectId!) });
    },
    [projectId],
  );
  useSocketEvent<{ taskId: string }>('comment:updated', ({ taskId }) => void qc.invalidateQueries({ queryKey: qk.comments(taskId) }));
  useSocketEvent<{ taskId: string }>('comment:deleted', ({ taskId }) => void qc.invalidateQueries({ queryKey: qk.comments(taskId) }));
  useSocketEvent('activity:new', () => void qc.invalidateQueries({ queryKey: ['activity', projectId] }), [projectId]);
  useSocketEvent<{ projectId: string }>(
    'project:updated',
    (p) => {
      if (p.projectId === projectId) void qc.invalidateQueries({ queryKey: qk.project(projectId) });
    },
    [projectId],
  );
  useSocketEvent<{ projectId: string }>(
    'project:deleted',
    (p) => {
      if (p.projectId === projectId) onProjectDeleted?.();
    },
    [projectId, onProjectDeleted],
  );
}
