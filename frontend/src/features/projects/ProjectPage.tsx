import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity as ActivityIcon,
  Archive,
  ArchiveRestore,
  CalendarDays,
  Columns3,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Settings,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { AvatarStack, Badge, EmptyState, ErrorState, ProgressBar, Skeleton } from '@/components/ui/Display';
import { Menu, MenuDivider, MenuItem } from '@/components/ui/Dropdown';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { useProjectRealtime } from '@/hooks/useRealtime';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage, parseError } from '@/services/api';
import { projectApi, taskApi } from '@/services/endpoints';
import type { TaskStatus } from '@/types';
import { PROJECT_STATUS } from '@/utils/constants';
import { cn, formatDate } from '@/utils/format';
import { CalendarView } from '../tasks/CalendarView';
import { KanbanBoard } from '../tasks/KanbanBoard';
import { ListView } from '../tasks/ListView';
import { TaskDrawer } from '../tasks/TaskDrawer';
import { TaskFilterBar } from '../tasks/TaskFilterBar';
import { TaskFormModal } from '../tasks/TaskFormModal';
import { matchesFilters, useTaskFilters } from '../tasks/useTaskFilters';
import { ActivityFeed } from './ActivityFeed';
import { ProjectFormModal } from './ProjectFormModal';
import { ProjectOverview } from './ProjectOverview';
import { ProjectSettings } from './ProjectSettings';
import { Lock } from 'lucide-react';
import { Link } from 'react-router';

const VIEWS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'board', label: 'Board', icon: Columns3 },
  { id: 'list', label: 'List', icon: List },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'activity', label: 'Activity', icon: ActivityIcon },
  { id: 'settings', label: 'Members & settings', icon: Settings },
] as const;
type View = (typeof VIEWS)[number]['id'];

export default function ProjectPage() {
  const { projectId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { setCurrentId, workspaces } = useWorkspace();
  const view = (params.get('view') as View) || 'board';
  const openTaskId = params.get('task');
  const filterState = useTaskFilters({ sort: 'updated' });
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState<{ status?: TaskStatus; due?: string } | null>(null);
  const [confirm, setConfirm] = useState<'delete' | null>(null);
  const [activityPage, setActivityPage] = useState(1);

  const projectQuery = useQuery({ queryKey: qk.project(projectId), queryFn: () => projectApi.get(projectId) });
  const project = projectQuery.data;
  const boardQuery = useQuery({
    queryKey: qk.board(projectId),
    queryFn: () => taskApi.list(projectId, { sort: 'position', limit: 500 }),
    enabled: Boolean(project),
  });
  const activity = useQuery({
    queryKey: qk.activity(projectId, activityPage),
    queryFn: () => projectApi.activity(projectId, { page: activityPage, limit: 20 }),
    enabled: Boolean(project) && (view === 'activity' || view === 'overview'),
  });

  const onDeleted = useCallback(() => {
    toast.warning('This project was deleted.');
    navigate(project ? `/w/${project.workspace}/projects` : '/');
  }, [navigate, project]);
  useProjectRealtime(project ? projectId : undefined, onDeleted);

  useEffect(() => {
    if (project && workspaces.some((w) => w.id === project.workspace)) setCurrentId(project.workspace);
  }, [project, workspaces, setCurrentId]);

  useBreadcrumbs(
    project
      ? [
          { label: project.workspaceName ?? 'Workspace', to: `/w/${project.workspace}` },
          { label: 'Projects', to: `/w/${project.workspace}/projects` },
          { label: project.name },
        ]
      : [{ label: 'Project' }],
  );

  const setView = (v: View) => {
    const next = new URLSearchParams(params);
    next.set('view', v);
    next.delete('page');
    setParams(next, { replace: true });
  };
  const openTask = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('task', id);
    setParams(next);
  };
  const closeTask = () => {
    const next = new URLSearchParams(params);
    next.delete('task');
    setParams(next);
  };

  const archive = useMutation({
    mutationFn: () => (project!.archived ? projectApi.unarchive(projectId) : projectApi.archive(projectId)),
    onSuccess: (p) => {
      qc.setQueryData(qk.project(projectId), p);
      void qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success(p.archived ? 'Project archived' : 'Project restored');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => projectApi.remove(projectId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['projects'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Project deleted');
      navigate(`/w/${project!.workspace}/projects`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const allTasks = useMemo(() => boardQuery.data?.items ?? [], [boardQuery.data]);
  const filtered = useMemo(
    () => allTasks.filter((t) => matchesFilters(t, filterState.filters, user?.id)),
    [allTasks, filterState.filters, user?.id],
  );
  const labels = useMemo(() => [...new Set(allTasks.flatMap((t) => t.labels))], [allTasks]);

  if (projectQuery.isError) {
    const status = parseError(projectQuery.error).status;
    return (
      <div className="page">
        {status === 404 ? (
          <EmptyState
            icon={<Lock size={22} />}
            title="Project not found"
            description="It may have been deleted, or you may not have access to it."
            action={
              <Link to="/" className="btn-pl btn-pl--primary">
                Back to dashboard
              </Link>
            }
          />
        ) : (
          <ErrorState message={errorMessage(projectQuery.error)} onRetry={() => void projectQuery.refetch()} />
        )}
      </div>
    );
  }

  if (!project) {
    return (
      <div className="page page--wide">
        <Skeleton height={32} width={280} className="mb-3" />
        <Skeleton height={16} width={420} className="mb-5" />
        <div className="row g-3">
          {[0, 1, 2, 3].map((i) => (
            <div className="col-12 col-md-6 col-xl-3" key={i}>
              <Skeleton height={320} radius={12} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const canManage = project.canManage;
  const readOnly = project.archived;
  const status = PROJECT_STATUS[project.status];

  return (
    <div className="page page--wide">
      <div className="page__header mb-3">
        <div className="min-w-0">
          <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
            <span className="nav-item__dot" style={{ background: project.color, width: 12, height: 12 }} aria-hidden />
            <h1 className="page__title truncate" data-testid="project-title">
              {project.name}
            </h1>
            <Badge tone={status.tone as 'primary'}>{status.label}</Badge>
            {project.archived && (
              <Badge>
                <Archive size={11} /> Archived · read-only
              </Badge>
            )}
          </div>
          <div className="d-flex align-items-center flex-wrap gap-3 fs-sm text-muted">
            <AvatarStack users={project.members} max={5} size="xs" />
            <span className="d-flex align-items-center gap-2" style={{ minWidth: 160 }}>
              <span style={{ width: 90 }}>
                <ProgressBar value={project.progress} color={project.color} />
              </span>
              <span className="tabular">{project.progress}%</span>
            </span>
            {project.dueDate && (
              <span className="d-inline-flex align-items-center gap-1">
                <CalendarDays size={13} /> Due {formatDate(project.dueDate)}
              </span>
            )}
          </div>
        </div>
        <div className="d-flex gap-2">
          {canManage && !readOnly && (
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreating({})} data-testid="new-task">
              New task
            </Button>
          )}
          {canManage && (
            <Menu
              align="end"
              label="Project actions"
              trigger={(p) => (
                <Button
                  {...p}
                  iconOnly
                  icon={<MoreHorizontal size={16} />}
                  aria-label="Project actions"
                  tooltip="More actions"
                  tooltipPos="bottom"
                />
              )}
            >
              {(close) => (
                <>
                  <MenuItem icon={<Pencil size={15} />} onSelect={() => (close(), setEditing(true))}>
                    Edit project
                  </MenuItem>
                  <MenuItem
                    icon={project.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                    onSelect={() => (close(), archive.mutate())}
                  >
                    {project.archived ? 'Restore project' : 'Archive project'}
                  </MenuItem>
                  <MenuDivider />
                  <MenuItem danger icon={<Trash2 size={15} />} onSelect={() => (close(), setConfirm('delete'))}>
                    Delete project
                  </MenuItem>
                </>
              )}
            </Menu>
          )}
        </div>
      </div>

      <div className="tabs-pl mb-4" role="tablist" aria-label="Project views">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={view === v.id}
            className="tabs-pl__tab"
            onClick={() => setView(v.id)}
            data-testid={`view-${v.id}`}
          >
            <v.icon size={15} aria-hidden /> {v.label}
          </button>
        ))}
      </div>

      {(view === 'board' || view === 'list' || view === 'calendar') && (
        <TaskFilterBar
          state={filterState}
          members={project.members}
          labels={labels}
          right={
            view === 'board' && filterState.activeCount > 0 ? (
              <span className="fs-xs text-muted">
                {filtered.length} of {allTasks.length} tasks
              </span>
            ) : undefined
          }
        />
      )}

      <div role="tabpanel" aria-label={VIEWS.find((v) => v.id === view)?.label}>
        {view === 'overview' && (
          <ProjectOverview
            project={project}
            tasks={allTasks}
            activity={activity.data?.items}
            activityLoading={activity.isLoading}
            onOpenTask={openTask}
          />
        )}
        {view === 'board' &&
          (boardQuery.isLoading ? (
            <div className="board">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} height={360} radius={12} />
              ))}
            </div>
          ) : boardQuery.isError ? (
            <ErrorState message={errorMessage(boardQuery.error)} onRetry={() => void boardQuery.refetch()} />
          ) : (
            <KanbanBoard
              projectId={projectId}
              tasks={filtered}
              canCreate={canManage}
              readOnly={readOnly}
              onOpen={openTask}
              onAdd={(s) => setCreating({ status: s })}
            />
          ))}
        {view === 'list' && <ListView projectId={projectId} state={filterState} onOpen={openTask} />}
        {view === 'calendar' && (
          <CalendarView
            tasks={filtered}
            onOpen={openTask}
            onCreate={canManage && !readOnly ? (date) => setCreating({ due: date }) : undefined}
          />
        )}
        {view === 'activity' && (
          <div className="card-pl">
            <div className="card-pl__body">
              <ActivityFeed items={activity.data?.items} loading={activity.isLoading} />
            </div>
            {activity.data && activity.data.meta.totalPages > 1 && (
              <PaginationLite page={activityPage} totalPages={activity.data.meta.totalPages} onPage={setActivityPage} />
            )}
          </div>
        )}
        {view === 'settings' && <ProjectSettings project={project} />}
      </div>

      {openTaskId && (
        <TaskDrawer
          key={openTaskId}
          taskId={openTaskId}
          projectId={projectId}
          members={project.members}
          readOnly={readOnly}
          onClose={closeTask}
        />
      )}
      <TaskFormModal
        open={Boolean(creating)}
        onClose={() => setCreating(null)}
        projectId={projectId}
        members={project.members}
        defaultStatus={creating?.status}
        defaultDue={creating?.due}
      />
      <ProjectFormModal open={editing} onClose={() => setEditing(false)} project={project} />
      <ConfirmDialog
        open={confirm === 'delete'}
        title="Delete project?"
        message={
          <>
            <strong>{project.name}</strong> and all of its {project.taskStats.total} tasks, comments and activity will be permanently
            deleted.
          </>
        }
        confirmLabel="Delete project"
        loading={remove.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}

function PaginationLite({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) {
  return (
    <div className={cn('pagination-pl')}>
      <span className="tabular">
        Page {page} of {totalPages}
      </span>
      <div className="d-flex gap-2">
        <Button size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Newer
        </Button>
        <Button size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Older
        </Button>
      </div>
    </div>
  );
}
