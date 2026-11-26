import { CheckCircle2, FolderKanban, Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/context/ThemeContext';

const POINTS = ['Kanban, list and calendar views', 'Real-time updates for your whole team', 'Role-based access for every workspace'];

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { theme, toggle } = useTheme();
  return (
    <div className="auth">
      <div className="auth__panel">
        <div className="auth__form">
          <div className="d-flex align-items-center justify-content-between mb-5">
            <span className="brand">
              <span className="brand__mark">
                <FolderKanban size={16} />
              </span>
              ProjectTemplate
            </span>
            <Button
              variant="ghost"
              iconOnly
              icon={theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              aria-label="Toggle theme"
              onClick={toggle}
            />
          </div>
          <h1 className="h3 mb-1">{title}</h1>
          <p className="text-muted mb-4">{subtitle}</p>
          {children}
          {footer && <div className="mt-4 text-center text-muted fs-sm">{footer}</div>}
        </div>
      </div>
      <aside className="auth__aside" aria-hidden>
        <div className="brand" style={{ color: '#fff' }}>
          <span className="brand__mark">
            <FolderKanban size={16} />
          </span>
          ProjectTemplate
        </div>
        <div>
          <h2 className="display-6 fw-semibold mb-3" style={{ color: '#fff', letterSpacing: '-0.03em', maxWidth: 520 }}>
            Plan the work. Ship it together.
          </h2>
          <p className="mb-4" style={{ color: '#b9b9d6', maxWidth: 460 }}>
            Workspaces, projects and tasks for focused teams — with boards that update the moment a teammate moves a card.
          </p>
          <ul className="list-unstyled d-flex flex-column gap-2 mb-0">
            {POINTS.map((p) => (
              <li key={p} className="d-flex align-items-center gap-2" style={{ color: '#d9d9ee' }}>
                <CheckCircle2 size={16} color="#9b9bff" /> {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="fs-xs mb-0" style={{ color: '#7d7d9c' }}>
          © {new Date().getFullYear()} ProjectTemplate
        </p>
      </aside>
    </div>
  );
}
