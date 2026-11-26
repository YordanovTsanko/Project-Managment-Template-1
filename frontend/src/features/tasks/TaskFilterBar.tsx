import { CalendarClock, Flag, ListFilter, Search, Tag, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Avatar, PriorityIcon, StatusIcon } from '@/components/ui/Display';
import { Select, type Option } from '@/components/ui/Dropdown';
import { useDebounced } from '@/hooks/useMediaQuery';
import type { TaskFilters } from '@/services/endpoints';
import type { TaskPriority, TaskStatus, UserRef } from '@/types';
import { PRIORITIES, STATUSES } from '@/utils/constants';
import { cn } from '@/utils/format';
import type { useTaskFilters } from './useTaskFilters';

const DUE_OPTIONS: Option<NonNullable<TaskFilters['due']>>[] = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'today', label: 'Due today' },
  { value: 'week', label: 'Due in 7 days' },
  { value: 'none', label: 'No due date' },
];

function Chip({ icon, label, count, active }: { icon: React.ReactNode; label: string; count?: number; active: boolean }) {
  return (
    <span className={cn('filter-btn', active && 'is-active')}>
      {icon}
      {label}
      {count ? <span className="filter-btn__count">{count}</span> : null}
    </span>
  );
}

interface Props {
  state: ReturnType<typeof useTaskFilters>;
  members?: UserRef[];
  labels?: string[];
  hideStatus?: boolean;
  hideAssignee?: boolean;
  right?: React.ReactNode;
}

export function TaskFilterBar({ state, members = [], labels = [], hideStatus, hideAssignee, right }: Props) {
  const { filters, setFilters, reset, activeCount } = state;
  const [q, setQ] = useState(filters.q ?? '');
  const debounced = useDebounced(q, 250);
  useEffect(() => {
    if ((filters.q ?? '') !== debounced) setFilters({ q: debounced || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);
  // External resets (e.g. "Reset filters" in an empty state) clear the search box.
  const [prevQ, setPrevQ] = useState(filters.q);
  if (prevQ !== filters.q) {
    setPrevQ(filters.q);
    if (!filters.q) setQ('');
  }

  const assigneeOptions: Option[] = [
    { value: 'me', label: 'Assigned to me', icon: <User size={14} /> },
    { value: 'unassigned', label: 'Unassigned', icon: <Avatar user={null} size="xs" /> },
    ...members.map((m) => ({ value: m.id, label: m.name, icon: <Avatar user={m} size="xs" /> })),
  ];
  const assigneeLabel = assigneeOptions.find((o) => o.value === filters.assignee)?.label;

  return (
    <div className="toolbar" role="search" aria-label="Filter tasks">
      <div className="toolbar__search input-group-pl">
        <Search size={15} className="input-group-pl__icon" aria-hidden />
        <input
          className="input-pl"
          placeholder="Search tasks…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search tasks"
          style={{ minHeight: 32 }}
        />
      </div>
      {!hideStatus && (
        <Select<TaskStatus>
          multiple
          block={false}
          ariaLabel="Filter by status"
          value={filters.status ?? []}
          onChange={(v) => setFilters({ status: v })}
          options={STATUSES.map((s) => ({ ...s, icon: <StatusIcon status={s.value} /> }))}
          clearable
          renderTrigger={() => (
            <Chip icon={<ListFilter size={13} />} label="Status" count={filters.status?.length} active={Boolean(filters.status?.length)} />
          )}
          triggerClassName="border-0 bg-transparent p-0"
        />
      )}
      <Select<TaskPriority>
        multiple
        block={false}
        ariaLabel="Filter by priority"
        value={filters.priority ?? []}
        onChange={(v) => setFilters({ priority: v })}
        options={PRIORITIES.map((p) => ({ ...p, icon: <PriorityIcon priority={p.value} /> }))}
        clearable
        renderTrigger={() => (
          <Chip icon={<Flag size={13} />} label="Priority" count={filters.priority?.length} active={Boolean(filters.priority?.length)} />
        )}
        triggerClassName="border-0 bg-transparent p-0"
      />
      {!hideAssignee && (
        <Select
          block={false}
          searchable
          ariaLabel="Filter by assignee"
          value={filters.assignee ?? null}
          onChange={(v) => setFilters({ assignee: v })}
          options={assigneeOptions}
          clearable
          renderTrigger={() => <Chip icon={<User size={13} />} label={assigneeLabel ?? 'Assignee'} active={Boolean(filters.assignee)} />}
          triggerClassName="border-0 bg-transparent p-0"
        />
      )}
      <Select
        multiple
        block={false}
        searchable
        ariaLabel="Filter by label"
        value={filters.labels ?? []}
        onChange={(v) => setFilters({ labels: v })}
        options={[...new Set([...labels, ...(filters.labels ?? [])])].sort().map((l) => ({ value: l, label: l }))}
        clearable
        emptyText="No labels yet"
        renderTrigger={() => (
          <Chip icon={<Tag size={13} />} label="Labels" count={filters.labels?.length} active={Boolean(filters.labels?.length)} />
        )}
        triggerClassName="border-0 bg-transparent p-0"
      />
      <Select
        block={false}
        ariaLabel="Filter by due date"
        value={filters.due ?? null}
        onChange={(v) => setFilters({ due: v })}
        options={DUE_OPTIONS}
        clearable
        renderTrigger={() => (
          <Chip
            icon={<CalendarClock size={13} />}
            label={DUE_OPTIONS.find((d) => d.value === filters.due)?.label ?? 'Due date'}
            active={Boolean(filters.due)}
          />
        )}
        triggerClassName="border-0 bg-transparent p-0"
      />
      {activeCount > 0 && (
        <Button
          variant="ghost"
          size="sm"
          icon={<X size={14} />}
          onClick={() => {
            setQ('');
            reset();
          }}
          data-testid="reset-filters"
        >
          Reset
        </Button>
      )}
      {right && <div className="ms-auto d-flex gap-2 align-items-center">{right}</div>}
    </div>
  );
}
