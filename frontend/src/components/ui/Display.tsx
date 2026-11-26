import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Equal,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { TaskPriority, TaskStatus, UserRef } from '@/types';
import { PRIORITY_LABEL, STATUS_LABEL } from '@/utils/constants';
import { cn, colorFor, initials } from '@/utils/format';
import { Button } from './Button';

// ------------------------------------------------------------------ Avatar
export function Avatar({
  user,
  size,
  className,
}: {
  user?: Pick<UserRef, 'name' | 'avatar'> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const name = user?.name ?? 'Unassigned';
  return (
    <span
      className={cn('avatar', size && size !== 'md' && `avatar--${size}`, className)}
      style={{ ['--avatar-bg' as string]: user ? colorFor(name) : 'var(--pl-surface-3)' }}
      title={name}
      aria-label={name}
      role="img"
    >
      {user?.avatar?.url ? <img src={user.avatar.url} alt="" loading="lazy" /> : user ? initials(name) : '?'}
    </span>
  );
}

export function AvatarStack({
  users,
  max = 4,
  size = 'sm',
}: {
  users: Array<Pick<UserRef, 'id' | 'name' | 'avatar'>>;
  max?: number;
  size?: 'xs' | 'sm' | 'md';
}) {
  const shown = users.slice(0, max);
  const rest = users.length - shown.length;
  return (
    <span className="avatar-stack">
      {shown.map((u) => (
        <Avatar key={u.id} user={u} size={size} />
      ))}
      {rest > 0 && <span className={cn('avatar avatar-stack__more', size && `avatar--${size}`)}>+{rest}</span>}
    </span>
  );
}

// ------------------------------------------------------------------ Badges
export function Badge({
  tone,
  children,
  className,
  dot,
}: {
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'outline';
  children: ReactNode;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span className={cn('badge-pl', tone && `badge-pl--${tone}`, className)}>
      {dot && <span className="dot" />}
      {children}
    </span>
  );
}

const STATUS_ICON: Record<TaskStatus, LucideIcon> = { todo: Circle, in_progress: CircleDashed, in_review: CircleDot, done: CircleCheck };
const PRIORITY_ICON: Record<TaskPriority, LucideIcon> = { low: ArrowDown, medium: Equal, high: ArrowUp, urgent: AlertTriangle };

export function StatusIcon({ status, size = 14 }: { status: TaskStatus; size?: number }) {
  const Icon = STATUS_ICON[status];
  return <Icon size={size} className={cn('status-icon', `status-${status}`)} aria-hidden />;
}
export function PriorityIcon({ priority, size = 14 }: { priority: TaskPriority; size?: number }) {
  const Icon = PRIORITY_ICON[priority];
  return <Icon size={size} className={cn('priority-icon', `priority-${priority}`)} aria-hidden />;
}
export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={cn('badge-pl status-badge', `status-${status}`)}>
      <StatusIcon status={status} size={12} />
      {STATUS_LABEL[status]}
    </span>
  );
}
export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <span className={cn('badge-pl priority-badge', `priority-${priority}`)}>
      <PriorityIcon priority={priority} size={12} />
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

export function LabelChips({ labels, max = 3 }: { labels: string[]; max?: number }) {
  if (!labels.length) return null;
  return (
    <span className="d-inline-flex flex-wrap gap-1">
      {labels.slice(0, max).map((l) => (
        <span key={l} className="label-chip">
          {l}
        </span>
      ))}
      {labels.length > max && <span className="label-chip">+{labels.length - max}</span>}
    </span>
  );
}

// ------------------------------------------------------------------ Card
export function Card({
  title,
  actions,
  children,
  className,
  bodyClassName,
  noBody,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  noBody?: boolean;
}) {
  return (
    <section className={cn('card-pl', className)}>
      {(title || actions) && (
        <header className="card-pl__header">
          {typeof title === 'string' ? <h2>{title}</h2> : title}
          {actions}
        </header>
      )}
      {noBody ? children : <div className={cn('card-pl__body', bodyClassName)}>{children}</div>}
    </section>
  );
}

// ------------------------------------------------------------------ States
export function EmptyState({
  icon,
  title,
  description,
  action,
  compact,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cn('empty-state', compact && 'empty-state--compact')}>
      {icon && <div className="empty-state__icon">{icon}</div>}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon={<AlertTriangle size={22} />}
      title="Something went wrong"
      description={message}
      action={onRetry && <Button onClick={onRetry}>Try again</Button>}
    />
  );
}

export function Skeleton({
  width = '100%',
  height = 14,
  className,
  radius,
}: {
  width?: number | string;
  height?: number | string;
  className?: string;
  radius?: number;
}) {
  return <span className={cn('skeleton', className)} style={{ width, height, borderRadius: radius }} aria-hidden />;
}

export function SkeletonList({ rows = 5, height = 44 }: { rows?: number; height?: number }) {
  return (
    <div className="d-flex flex-column gap-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={height} radius={8} />
      ))}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="d-flex align-items-center justify-content-center gap-2 py-5 text-muted" role="status">
      <span className="spinner" aria-hidden /> {label}…
    </div>
  );
}

// ------------------------------------------------------------------ Pagination
export function Pagination({
  page,
  totalPages,
  total,
  limit,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPage: (p: number) => void;
}) {
  if (total === 0) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  const pages: Array<number | '…'> = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }
  return (
    <nav className="pagination-pl" aria-label="Pagination">
      <span className="tabular">
        {from}–{to} of {total}
      </span>
      <div className="pagination-pl__pages">
        <button className="pagination-pl__page" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft size={14} />
        </button>
        {pages.map((p, i) =>
          p === '…' ? (
            <span key={`e${i}`} className="px-1">
              …
            </span>
          ) : (
            <button
              key={p}
              className="pagination-pl__page tabular"
              aria-current={p === page ? 'page' : undefined}
              onClick={() => onPage(p)}
            >
              {p}
            </button>
          ),
        )}
        <button className="pagination-pl__page" onClick={() => onPage(page + 1)} disabled={page >= totalPages} aria-label="Next page">
          <ChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
}

export function ProgressBar({ value, color, label }: { value: number; color?: string; label?: string }) {
  return (
    <div
      className="progress-pl"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? 'Progress'}
    >
      <div className="progress-pl__bar" style={{ width: `${Math.max(0, Math.min(100, value))}%`, ['--bar' as string]: color }} />
    </div>
  );
}

export function WorkspaceLogo({ ws, size }: { ws: { name: string; color?: string; logo?: { url: string } | null }; size?: 'lg' }) {
  return (
    <span className={cn('ws-logo', size === 'lg' && 'ws-logo--lg')} style={{ ['--c' as string]: ws.color }} aria-hidden>
      {ws.logo?.url ? <img src={ws.logo.url} alt="" /> : ws.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
