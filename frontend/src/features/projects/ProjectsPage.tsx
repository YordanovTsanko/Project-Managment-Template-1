import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Archive, CalendarDays, FolderKanban, Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { AvatarStack, EmptyState, ErrorState, Pagination, ProgressBar, Skeleton } from '@/components/ui/Display';
import { Select } from '@/components/ui/Dropdown';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useDebounced } from '@/hooks/useMediaQuery';
import { qk } from '@/hooks/queryKeys';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage } from '@/services/api';
import { projectApi } from '@/services/endpoints';
import type { Project, ProjectStatus } from '@/types';
import { PROJECT_STATUS, PROJECT_STATUSES } from '@/utils/constants';
import { cn, dueState, formatShortDate } from '@/utils/format';
import { ProjectFormModal } from './ProjectFormModal';

function ProjectCard({ p }: { p: Project }) {
  const due = dueState(p.dueDate, p.status === 'completed');
  return (
    <Link to={`/projects/${p.id}`} className="card-pl card-pl--interactive project-card" data-testid="project-card">
      <div
        className="project-card__cover"
        style={{ ['--cover' as string]: p.coverImage ? `url(${p.coverImage.url})` : `linear-gradient(135deg, ${p.color}, ${p.color}aa)` }}
      >
        {p.archived && (
          <span className="badge-pl position-absolute" style={{ top: 10, right: 10 }}>
            <Archive size={11} /> Archived
          </span>
        )}
      </div>
      <div className="project-card__body">
        <div className="d-flex align-items-start justify-content-between gap-2">
          <h3 className="project-card__title">{p.name}</h3>
          <span className={cn('badge-pl', `badge-pl--${PROJECT_STATUS[p.status].tone}`)}>{PROJECT_STATUS[p.status].label}</span>
        </div>
        <p className="project-card__desc">{p.description || 'No description'}</p>
        <div className="mt-auto">
          <div className="d-flex justify-content-between fs-xs text-muted mb-1 tabular">
            <span>
              {p.taskStats.done}/{p.taskStats.total} tasks
            </span>
            <span>{p.progress}%</span>
          </div>
          <ProgressBar value={p.progress} color={p.color} />
        </div>
        <div className="d-flex align-items-center justify-content-between">
          <AvatarStack users={p.members} max={4} size="xs" />
          {p.dueDate && (
            <span className={cn('due', due === 'overdue' && 'is-overdue', due === 'soon' && 'is-soon')}>
              <CalendarDays size={12} /> {formatShortDate(p.dueDate)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

const SORTS = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'created', label: 'Newest' },
  { value: 'name', label: 'Name' },
  { value: 'dueDate', label: 'Due date' },
];

export default function ProjectsPage() {
  const { current, canManage } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState(params.get('q') ?? '');
  const debounced = useDebounced(q, 300);
  useBreadcrumbs([{ label: current?.name ?? 'Workspace', to: `/w/${current?.id}` }, { label: 'Projects' }]);

  const status = (params.get('status') as ProjectStatus | null) ?? undefined;
  const archived = params.get('archived') ?? 'false';
  const sort = params.get('sort') ?? 'updated';
  const page = Number(params.get('page') ?? 1);

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const filters = { q: debounced || undefined, status, archived, sort, page, limit: 12 };
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: qk.projects(current!.id, filters),
    queryFn: () => projectApi.list(current!.id, filters),
    placeholderData: keepPreviousData,
  });
  const hasFilters = Boolean(debounced || status || archived !== 'false' || sort !== 'updated');

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Projects</h1>
          <p className="page__subtitle">{data ? `${data.meta.total} project${data.meta.total === 1 ? '' : 's'}` : ' '}</p>
        </div>
        {canManage && (
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreating(true)}>
            New project
          </Button>
        )}
      </div>

      <div className="toolbar">
        <div className="toolbar__search input-group-pl">
          <Search size={15} className="input-group-pl__icon" aria-hidden />
          <input
            className="input-pl"
            placeholder="Search projects…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              update({ q: e.target.value || null });
            }}
            aria-label="Search projects"
          />
        </div>
        <div style={{ minWidth: 150 }}>
          <Select
            compact
            ariaLabel="Filter by status"
            value={status ?? null}
            onChange={(v) => update({ status: v })}
            clearable
            placeholder="All statuses"
            options={PROJECT_STATUSES.map((s) => ({ value: s.value, label: s.label }))}
          />
        </div>
        <div className="segmented" role="group" aria-label="Archived filter">
          {[
            ['false', 'Active'],
            ['true', 'Archived'],
            ['all', 'All'],
          ].map(([v, l]) => (
            <button key={v} type="button" aria-pressed={archived === v} onClick={() => update({ archived: v === 'false' ? null : v })}>
              {l}
            </button>
          ))}
        </div>
        <div style={{ minWidth: 170 }} className="ms-md-auto">
          <Select
            compact
            ariaLabel="Sort projects"
            value={sort}
            onChange={(v) => update({ sort: v === 'updated' ? null : v })}
            options={SORTS}
            align="end"
          />
        </div>
        {hasFilters && (
          <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => (setQ(''), setParams({}, { replace: true }))}>
            Reset
          </Button>
        )}
      </div>

      {isError ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <div className="row g-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="col-12 col-md-6 col-xl-4">
              <Skeleton height={240} radius={12} />
            </div>
          ))}
        </div>
      ) : data!.items.length === 0 ? (
        <div className="card-pl">
          <EmptyState
            icon={<FolderKanban size={22} />}
            title={hasFilters ? 'No projects match your filters' : 'No projects yet'}
            description={
              hasFilters
                ? 'Try a different search or reset the filters.'
                : canManage
                  ? 'Create your first project to start planning work.'
                  : 'You’ll see projects here once a manager adds you to one.'
            }
            action={
              hasFilters ? (
                <Button onClick={() => (setQ(''), setParams({}, { replace: true }))}>Reset filters</Button>
              ) : (
                canManage && (
                  <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreating(true)}>
                    New project
                  </Button>
                )
              )
            }
          />
        </div>
      ) : (
        <>
          <div className={cn('row g-3', isFetching && 'opacity-75')}>
            {data!.items.map((p) => (
              <div key={p.id} className="col-12 col-md-6 col-xl-4">
                <ProjectCard p={p} />
              </div>
            ))}
          </div>
          {data!.meta.totalPages > 1 && (
            <div className="card-pl mt-3">
              <Pagination {...data!.meta} onPage={(p) => update({ page: String(p) })} />
            </div>
          )}
        </>
      )}
      <ProjectFormModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
