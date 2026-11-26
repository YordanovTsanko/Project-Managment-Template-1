import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { refreshAccessToken, setSessionExpiredHandler, tokenStore } from '@/services/api';
import { authApi } from '@/services/endpoints';
import { connectSocket, disconnectSocket } from '@/services/socket';
import type { User } from '@/types';

type Status = 'loading' | 'authenticated' | 'guest';

interface AuthValue {
  status: Status;
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
  setSession: (u: User, accessToken: string) => void;
}

const AuthCtx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const qc = useQueryClient();

  const setSession = useCallback((u: User, token: string) => {
    tokenStore.set(token);
    setUser(u);
    setStatus('authenticated');
    connectSocket();
  }, []);

  const clearSession = useCallback(() => {
    tokenStore.set(null);
    disconnectSocket();
    setUser(null);
    setStatus('guest');
    qc.clear();
  }, [qc]);

  // Restore the session from the httpOnly refresh cookie on first load.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await refreshAccessToken();
      if (cancelled) return;
      if (!token) return setStatus('guest');
      try {
        const me = await authApi.me();
        if (!cancelled) setSession(me, token);
      } catch {
        if (!cancelled) clearSession();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setSession, clearSession]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      clearSession();
      toast.error('Your session has expired. Please sign in again.');
    });
  }, [clearSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.login({ email, password });
      setSession(res.user, res.accessToken);
      return res.user;
    },
    [setSession],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await authApi.register({ name, email, password });
      setSession(res.user, res.accessToken);
      return res.user;
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({ status, user, login, register, logout, setUser, setSession }),
    [status, user, login, register, logout, setSession],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
