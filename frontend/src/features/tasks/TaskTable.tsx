import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Avatar, LabelChips, PriorityBadge, StatusBadge, StatusIcon } from '@/components/ui/Display';
import type { TaskFilters } from '@/services/endpoints';
import type { Task } from '@/types';
import { cn, dueState, formatShortDate, timeAgo } from '@/utils/format';

type SortKey = NonNullable<TaskFilters['sort']>;

function SortHeader({
  label,
  k,
  filters,
  onSort,
}: {
  label: string;
  k: SortKey;
  filters: TaskFilters;
  onSort: (k: SortKey, order: 'asc' | 'desc') => void;
}) {
  const active = filters.sort === k;
  const defaultDir: 'asc' | 'desc' = k === 'dueDate' ? 'asc' : 'desc';
  const dir = active ? (filters.order ?? defaultDir) : undefined;
  const Icon = !active ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        className={cn('sort-btn', active && 'is-active')}
        onClick={() => onSort(k, active ? (dir === 'asc' ? 'desc' : 'asc') : defaultDir)}
      >
        {label} <Icon size={12} aria-hidden />
      </button>
    </th>
  );
}

interface Props {
  tasks: Task[];
  filters: TaskFilters;
  onSort: (k: SortKey, order: 'asc' | 'desc') => void;
  onOpen: (task: Task) => void;
  showProject?: boolean;
}

export function TaskTable({ tasks, filters, onSort, onOpen, showProject }: Props) {
  return (
    <div className="table-scroll">
      <table className="table-pl" data-testid="task-table">
        <thead>
          <tr>
            <th style={{ minWidth: 260 }}>Task</th>
            {showProject && <th>Project</th>}
            <th>Status</th>
            <SortHeader label="Priority" k="priority" filters={filters} onSort={onSort} />
            <th>Assignee</th>
            <SortHeader label="Due" k="dueDate" filters={filters} onSort={onSort} />
            <th>Labels</th>
            <SortHeader label="Updated" k="updated" filters={filters} onSort={onSort} />
            <SortHeader label="Created" k="created" filters={filters} onSort={onSort} />
          </tr>
        </thead>
        <tbody>
          {tasks.map((t) => {
            const due = dueState(t.dueDate, t.status === 'done');
            const project = typeof t.project === 'object' ? t.project : null;
            return (
              <tr
                key={t.id}
                className="is-clickable"
                tabIndex={0}
                onClick={() => onOpen(t)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(t))}
                aria-label={`Open task ${t.title}`}
              >
                <td>
                  <div className="d-flex align-items-center gap-2 min-w-0">
                    <StatusIcon status={t.status} />
                    <span
                      className={cn('fw-medium truncate', t.status === 'done' && 'text-muted text-decoration-line-through')}
                      style={{ maxWidth: 380 }}
                    >
                      {t.title}
                    </span>
                  </div>
                </td>
                {showProject && (
                  <td>
                    <span className="d-inline-flex align-items-center gap-2 text-nowrap">
                      <span className="nav-item__dot" style={{ background: project?.color }} />
                      {project?.name}
                    </span>
                  </td>
                )}
                <td>
                  <StatusBadge status={t.status} />
                </td>
                <td>
                  <PriorityBadge priority={t.priority} />
                </td>
                <td>
                  <span className="d-inline-flex align-items-center gap-2 text-nowrap">
                    <Avatar user={t.assignee} size="xs" />
                    <span className={t.assignee ? '' : 'text-faint'}>{t.assignee?.name ?? 'Unassigned'}</span>
                  </span>
                </td>
                <td>
                  {t.dueDate ? (
                    <span className={cn('due', due === 'overdue' && 'is-overdue', due === 'soon' && 'is-soon')}>
                      {formatShortDate(t.dueDate)}
                    </span>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </td>
                <td>
                  <LabelChips labels={t.labels} max={2} />
                </td>
                <td className="text-muted text-nowrap fs-sm">{timeAgo(t.updatedAt)}</td>
                <td className="text-muted text-nowrap fs-sm">{formatShortDate(t.createdAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
