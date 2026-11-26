import { ServerCrash } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { checkHealth } from '@/services/health';
import { Button } from './ui/Button';

const MAX_ATTEMPTS = 10; // ≈ 2.5 minutes with the backoff below — enough for free-tier cold starts.
const SHOW_LOADER_AFTER_MS = 700;
const backoff = (attempt: number) => Math.min(1000 * 2 ** attempt, 20_000);

type Phase = 'checking' | 'waking' | 'ready' | 'failed';

/**
 * Pings GET /api/health before rendering the app. When the backend is asleep
 * (free hosting) a full-screen loader is shown while we retry with exponential
 * backoff. Retries are bounded; afterwards the user can retry manually.
 */
export function BackendGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('checking');
  const [attempt, setAttempt] = useState(0);
  const [showLoader, setShowLoader] = useState(false);
  const current = useRef({ cancelled: false });

  // Each run gets its own cancellation token; state is only set after awaits.
  const loop = useCallback(async (token: { cancelled: boolean }) => {
    const controller = new AbortController();
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      let ok = false;
      try {
        ok = await checkHealth(controller.signal);
      } catch {
        /* network error — server still asleep */
      }
      if (token.cancelled) return controller.abort();
      if (ok) return setPhase('ready');
      setAttempt(i + 1);
      setPhase('waking');
      await new Promise((r) => setTimeout(r, backoff(i)));
      if (token.cancelled) return;
    }
    setShowLoader(true);
    setPhase('failed');
  }, []);

  useEffect(() => {
    const token = { cancelled: false };
    current.current = token;
    const timer = setTimeout(() => setShowLoader(true), SHOW_LOADER_AFTER_MS);
    const kick = setTimeout(() => void loop(token), 0);
    return () => {
      clearTimeout(timer);
      clearTimeout(kick);
      token.cancelled = true;
    };
  }, [loop]);

  const retry = () => {
    current.current.cancelled = true;
    const token = { cancelled: false };
    current.current = token;
    setPhase('checking');
    setAttempt(0);
    void loop(token);
  };

  if (phase === 'ready') return <>{children}</>;
  if (!showLoader && phase === 'checking') return null;

  return (
    <div className="wake" role="status" aria-live="polite">
      <div className="wake__card">
        {phase === 'failed' ? (
          <>
            <div className="empty-state__icon mx-auto mb-4">
              <ServerCrash size={22} />
            </div>
            <h1 className="h5 mb-2">We can’t reach the server</h1>
            <p className="text-muted mb-4">The backend did not respond after several attempts. It may be down or still starting up.</p>
            <Button variant="primary" onClick={retry}>
              Try again
            </Button>
          </>
        ) : (
          <>
            <div className="wake__orb" aria-hidden />
            <h1 className="h5 mb-2">Waking up the server…</h1>
            <p className="text-muted mb-0">The backend runs on free hosting and sleeps when idle. This usually takes under a minute.</p>
            <div className="wake__bar" aria-hidden>
              <span style={{ width: `${Math.min(95, (attempt / MAX_ATTEMPTS) * 100)}%` }} />
            </div>
            <p className="fs-xs text-faint mt-2 mb-0 tabular">
              Attempt {Math.max(1, attempt)} of {MAX_ATTEMPTS}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
