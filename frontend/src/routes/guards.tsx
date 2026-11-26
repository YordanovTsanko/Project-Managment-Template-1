import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/context/AuthContext';
import type { PlatformRole } from '@/types';

function FullPageSpinner() {
  return (
    <div className="d-grid min-vh-100" style={{ placeItems: 'center' }} role="status" aria-label="Loading">
      <span className="spinner text-primary" style={{ width: 28, height: 28 }} />
    </div>
  );
}

/** Redirects guests to /login (remembering where they were going). */
export function ProtectedRoute({ children, roles }: { children: ReactNode; roles?: PlatformRole[] }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'guest') return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  // UX-only check — the backend enforces roles on every request.
  if (roles && user && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'authenticated') {
    const next = new URLSearchParams(location.search).get('next');
    return <Navigate to={next && next.startsWith('/') && !next.startsWith('//') ? next : '/'} replace />;
  }
  return <>{children}</>;
}
