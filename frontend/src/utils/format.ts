import { differenceInCalendarDays, format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday, parseISO } from 'date-fns';

export const cn = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

const toDate = (d: string | Date) => (typeof d === 'string' ? parseISO(d) : d);

export function formatDate(d: string | Date | null | undefined, pattern = 'MMM d, yyyy') {
  if (!d) return '—';
  return format(toDate(d), pattern);
}

export function formatShortDate(d: string | Date | null | undefined) {
  if (!d) return '';
  const date = toDate(d);
  if (isToday(date)) return 'Today';
  if (isTomorrow(date)) return 'Tomorrow';
  if (isYesterday(date)) return 'Yesterday';
  return format(date, date.getFullYear() === new Date().getFullYear() ? 'MMM d' : 'MMM d, yyyy');
}

export function timeAgo(d: string | Date) {
  const date = toDate(d);
  if (Date.now() - date.getTime() < 45_000) return 'just now';
  return `${formatDistanceToNowStrict(date)} ago`;
}

export type DueState = 'overdue' | 'soon' | 'normal' | 'none';
export function dueState(due: string | null, done = false): DueState {
  if (!due) return 'none';
  if (done) return 'normal';
  const days = differenceInCalendarDays(toDate(due), new Date());
  if (days < 0) return 'overdue';
  if (days <= 1) return 'soon';
  return 'normal';
}

/** yyyy-mm-dd for <input type="date"> (local calendar date). */
export function toDateInput(d: string | null | undefined) {
  return d ? format(toDate(d), 'yyyy-MM-dd') : '';
}

/** Converts a yyyy-mm-dd input to an ISO timestamp at local 17:00 (end of business day). */
export function fromDateInput(v: string | null | undefined): string | null {
  if (!v) return null;
  const [y, m, day] = v.split('-').map(Number);
  return new Date(y!, m! - 1, day!, 17, 0, 0).toISOString();
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

const AVATAR_COLORS = ['#5b5bd6', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6'];
export function colorFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length]!;
}
