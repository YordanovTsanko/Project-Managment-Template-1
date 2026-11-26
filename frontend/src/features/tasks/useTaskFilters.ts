import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { TaskFilters } from '@/services/endpoints';
import type { Task, TaskPriority, TaskStatus } from '@/types';
import { differenceInCalendarDays, parseISO } from 'date-fns';

const LIST_KEYS = ['status', 'priority', 'labels'] as const;
export const FILTER_KEYS = ['q', 'status', 'priority', 'assignee', 'labels', 'due', 'sort', 'order', 'page'] as const;

/** Task filters live in the URL so views are shareable and survive refreshes. */
export function useTaskFilters(defaults: Partial<TaskFilters> = {}) {
  const [params, setParams] = useSearchParams();

  const filters = useMemo<TaskFilters>(() => {
    const list = (k: string) => (params.get(k) ? params.get(k)!.split(',').filter(Boolean) : []);
    return {
      q: params.get('q') ?? undefined,
      status: list('status') as TaskStatus[],
      priority: list('priority') as TaskPriority[],
      assignee: params.get('assignee') ?? undefined,
      labels: list('labels'),
      due: (params.get('due') as TaskFilters['due']) ?? undefined,
      sort: (params.get('sort') as TaskFilters['sort']) ?? defaults.sort ?? 'updated',
      order: (params.get('order') as TaskFilters['order']) ?? undefined,
      page: Number(params.get('page') ?? 1) || 1,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const setFilters = useCallback(
    (patch: Partial<Record<(typeof FILTER_KEYS)[number], string | string[] | number | undefined | null>>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            const val = Array.isArray(v) ? v.join(',') : v === undefined || v === null ? '' : String(v);
            if (val) next.set(k, val);
            else next.delete(k);
          }
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const reset = useCallback(() => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        FILTER_KEYS.forEach((k) => next.delete(k));
        return next;
      },
      { replace: true },
    );
  }, [setParams]);

  const activeCount =
    (filters.q ? 1 : 0) +
    LIST_KEYS.reduce((n, k) => n + ((filters[k] as string[]).length ? 1 : 0), 0) +
    (filters.assignee ? 1 : 0) +
    (filters.due ? 1 : 0);

  return { filters, setFilters, reset, activeCount };
}

/** Client-side equivalent of the backend filter (used by the board and calendar, which hold all tasks). */
export function matchesFilters(t: Task, f: TaskFilters, userId?: string) {
  if (f.status?.length && !f.status.includes(t.status)) return false;
  if (f.priority?.length && !f.priority.includes(t.priority)) return false;
  if (f.assignee === 'me' && t.assignee?.id !== userId) return false;
  if (f.assignee === 'unassigned' && t.assignee) return false;
  if (f.assignee && f.assignee !== 'me' && f.assignee !== 'unassigned' && t.assignee?.id !== f.assignee) return false;
  if (f.labels?.length && !f.labels.every((l) => t.labels.includes(l))) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    if (!t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q) && !t.labels.some((l) => l.includes(q)))
      return false;
  }
  if (f.due) {
    if (f.due === 'none') return !t.dueDate;
    if (!t.dueDate) return false;
    const days = differenceInCalendarDays(parseISO(t.dueDate), new Date());
    if (f.due === 'overdue') return parseISO(t.dueDate).getTime() < Date.now() && t.status !== 'done';
    if (f.due === 'today') return days === 0;
    if (f.due === 'week') return days >= 0 && days < 7;
  }
  return true;
}
