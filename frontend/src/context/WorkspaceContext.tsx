import { useQuery } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { workspaceApi } from '@/services/endpoints';
import { joinWorkspace } from '@/services/socket';
import type { Workspace } from '@/types';
import { isManager } from '@/utils/constants';
import { useAuth } from './AuthContext';

const KEY = 'projecttemplate.workspace';

interface WorkspaceValue {
  workspaces: Workspace[];
  isLoading: boolean;
  current: Workspace | null;
  currentId: string | null;
  setCurrentId: (id: string) => void;
  canManage: boolean;
  canCreateWorkspace: boolean;
}

const Ctx = createContext<WorkspaceValue | null>(null);

export const workspaceKeys = { all: ['workspaces'] as const };

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const [currentId, setId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  });

  const { data: workspaces = [], isLoading } = useQuery({
    queryKey: workspaceKeys.all,
    queryFn: workspaceApi.list,
    enabled: status === 'authenticated',
  });

  const current = useMemo(() => workspaces.find((w) => w.id === currentId) ?? workspaces[0] ?? null, [workspaces, currentId]);

  const setCurrentId = useCallback((id: string) => {
    setId(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    joinWorkspace(status === 'authenticated' ? (current?.id ?? null) : null);
  }, [current?.id, status]);

  const value = useMemo<WorkspaceValue>(
    () => ({
      workspaces,
      isLoading: status === 'authenticated' && isLoading,
      current,
      currentId: current?.id ?? null,
      setCurrentId,
      canManage: isManager(current?.myRole),
      canCreateWorkspace: user?.role === 'admin' || user?.role === 'project_manager',
    }),
    [workspaces, isLoading, current, setCurrentId, status, user?.role],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
