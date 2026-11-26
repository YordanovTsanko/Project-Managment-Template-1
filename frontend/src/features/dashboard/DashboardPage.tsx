import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2, FolderKanban, FolderOpen, ListTodo, UserCheck, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/Button';
import { Avatar, Card, EmptyState, ErrorState, PriorityIcon, ProgressBar, Skeleton, StatusIcon } from '@/components/ui/Display';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useCssVars } from '@/hooks/useCssVars';
import { qk } from '@/hooks/queryKeys';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage } from '@/services/api';
import { dashboardApi } from '@/services/endpoints';
import type { TaskPriority, TaskStatus } from '@/types';
import { PRIORITIES, PRIORITY_LABEL, PROJECT_STATUS, STATUSES } from '@/utils/constants';
import { cn, dueState, formatShortDate } from '@/utils/format';
import { ActivityFeed } from '../projects/ActivityFeed';
import { ProjectFormModal } from '../projects/ProjectFormModal';

function Stat({
  label,
  value,
  icon,
  meta,
  tone,
}: {
  label: string;
  value: number | string;
  icon: ReactNode;
  meta?: ReactNode;
  tone?: string;
}) {
  return (
    <div className="card-pl stat-card">
      <div className="stat-card__top">
        <span>{label}</span>
        <span className="stat-card__icon" style={tone ? { color: tone } : undefined}>
          {icon}
        </span>
      </div>
      <div className="stat-card__value" data-testid={`stat-${label.toLowerCase().replace(/\s+/g, '-')}`}>
        {value}
      </div>
      {meta && <div className="stat-card__meta">{meta}</div>}
    </div>
  );
}

const COLOR_VARS = [
  'pl-status-todo',
  'pl-status-in_progress',
  'pl-status-in_review',
  'pl-status-done',
  'pl-priority-low',
  'pl-priority-medium',
  'pl-priority-high',
  'pl-priority-urgent',
  'pl-primary',
  'pl-border',
  'pl-text-muted',
  'pl-surface',
  'pl-success',
] as const;

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card-pl px-3 py-2 fs-sm" style={{ boxShadow: 'var(--pl-shadow-lg)' }}>
      {label && <div className="fw-medium mb-1">{label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="d-flex align-items-center gap-2">
          <span style={{ width: 8, height: 8, borderRadius: 2, background: p.color }} />
          <span className="text-muted">{p.name}</span>
          <strong className="ms-auto tabular">{p.value}</strong>
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const { current, canManage } = useWorkspace();
  const { user } = useAuth();
  const [creating, setCreating] = useState(false);
  const c = useCssVars(COLOR_VARS);
  useBreadcrumbs([{ label: current?.name ?? 'Workspace' }, { label: 'Dashboard' }]);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: qk.dashboard(current!.id),
    queryFn: () => dashboardApi.get(current!.id),
    enabled: Boolean(current),
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  if (isError)
    return (
      <div className="page">
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      </div>
    );

  const statusData = data ? STATUSES.map((s) => ({ name: s.label, key: s.value, value: data.tasks.byStatus[s.value] ?? 0 })) : [];
  const priorityData = data
    ? PRIORITIES.map((p) => ({ name: p.label, key: p.value, value: data.tasks.byPriority[p.value] ?? 0 })).reverse()
    : [];
  const trendData = data?.trend.map((t) => ({ ...t, label: formatShortDate(t.date) })) ?? [];
  const openTasks = data ? data.tasks.total - data.tasks.completed : 0;

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">
            {greeting}, {user?.name.split(' ')[0]}
          </h1>
          <p className="page__subtitle">Here’s what’s happening in {current?.name}.</p>
        </div>
        {canManage && (
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreating(true)}>
            New project
          </Button>
        )}
      </div>

      <div className="row g-3 mb-4">
        {isLoading || !data ? (
          Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="col-6 col-md-4 col-xl">
              <Skeleton height={112} radius={12} />
            </div>
          ))
        ) : (
          <>
            <div className="col-6 col-md-4 col-xl">
              <Stat
                label="Total projects"
                value={data.projects.total}
                icon={<FolderKanban size={16} />}
                meta={`${data.projects.archived} archived`}
              />
            </div>
            <div className="col-6 col-md-4 col-xl">
              <Stat label="Active projects" value={data.projects.active} icon={<FolderOpen size={16} />} tone={c['pl-primary']} />
            </div>
            <div className="col-6 col-md-4 col-xl">
              <Stat label="Completed projects" value={data.projects.completed} icon={<CheckCircle2 size={16} />} tone={c['pl-success']} />
            </div>
            <div className="col-6 col-md-4 col-xl">
              <Stat label="Total tasks" value={data.tasks.total} icon={<ListTodo size={16} />} meta={`${openTasks} open`} />
            </div>
            <div className="col-6 col-md-4 col-xl">
              <Stat
                label="Completed tasks"
                value={data.tasks.completed}
                icon={<CheckCircle2 size={16} />}
                tone={c['pl-status-done']}
                meta={data.tasks.total ? `${Math.round((data.tasks.completed / data.tasks.total) * 100)}% completion` : '—'}
              />
            </div>
            <div className="col-6 col-md-4 col-xl">
              <Stat
                label="Overdue tasks"
                value={data.tasks.overdue}
                icon={<AlertTriangle size={16} />}
                tone={data.tasks.overdue ? c['pl-priority-urgent'] : undefined}
              />
            </div>
            <div className="col-12 col-md-4 col-xl">
              <Stat
                label="Assigned to me"
                value={data.tasks.assignedToMeOpen}
                icon={<UserCheck size={16} />}
                meta={<Link to={`/w/${current!.id}/my-tasks`}>{data.tasks.assignedToMe} total · view my tasks</Link>}
              />
            </div>
          </>
        )}
      </div>

      <div className="row g-3 mb-4">
        <div className="col-12 col-xl-8">
          <Card title="Last 14 days" actions={<span className="fs-xs text-muted">Tasks created vs completed</span>}>
            {isLoading ? (
              <Skeleton height={240} />
            ) : (
              <div style={{ height: 240 }} aria-label="Line chart of tasks created and completed over the last 14 days" role="img">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ left: -24, right: 8, top: 8 }}>
                    <defs>
                      <linearGradient id="gCompleted" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={c['pl-status-done']} stopOpacity={0.3} />
                        <stop offset="100%" stopColor={c['pl-status-done']} stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gCreated" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={c['pl-primary']} stopOpacity={0.25} />
                        <stop offset="100%" stopColor={c['pl-primary']} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={c['pl-border']} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: c['pl-text-muted'] }}
                      tickLine={false}
                      axisLine={false}
                      interval="preserveStartEnd"
                      minTickGap={16}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: c['pl-text-muted'] }} tickLine={false} axisLine={false} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="created" name="Created" stroke={c['pl-primary']} fill="url(#gCreated)" strokeWidth={2} />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Completed"
                      stroke={c['pl-status-done']}
                      fill="url(#gCompleted)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
        <div className="col-12 col-md-6 col-xl-4">
          <Card title="Tasks by status">
            {isLoading ? (
              <Skeleton height={240} />
            ) : data?.tasks.total ? (
              <div className="d-flex align-items-center gap-3 flex-wrap justify-content-center">
                <div style={{ width: 170, height: 170 }} role="img" aria-label="Donut chart of tasks by status">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={2}
                        stroke={c['pl-surface']}
                        strokeWidth={2}
                      >
                        {statusData.map((s) => (
                          <Cell key={s.key} fill={c[`pl-status-${s.key as TaskStatus}`]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="list-unstyled mb-0 d-flex flex-column gap-2 fs-sm">
                  {statusData.map((s) => (
                    <li key={s.key} className="d-flex align-items-center gap-2">
                      <StatusIcon status={s.key as TaskStatus} />
                      <span className="text-muted">{s.name}</span>
                      <strong className="ms-3 tabular">{s.value}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <EmptyState compact title="No tasks yet" description="Create a project and add tasks to see the breakdown." />
            )}
          </Card>
        </div>
        <div className="col-12 col-md-6 col-xl-4">
          <Card title="Open tasks by priority">
            {isLoading ? (
              <Skeleton height={200} />
            ) : (
              <div style={{ height: 200 }} role="img" aria-label="Bar chart of open tasks by priority">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={priorityData} margin={{ left: -24, right: 8, top: 8 }}>
                    <CartesianGrid stroke={c['pl-border']} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: c['pl-text-muted'] }} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: c['pl-text-muted'] }} tickLine={false} axisLine={false} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: c['pl-border'], opacity: 0.4 }} />
                    <Bar dataKey="value" name="Open tasks" radius={[6, 6, 0, 0]} maxBarSize={42}>
                      {priorityData.map((p) => (
                        <Cell key={p.key} fill={c[`pl-priority-${p.key as TaskPriority}`]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
        <div className="col-12 col-xl-8">
          <Card
            title="Project progress"
            actions={
              <Link to={`/w/${current!.id}/projects`} className="fs-sm">
                All projects
              </Link>
            }
          >
            {isLoading ? (
              <Skeleton height={200} />
            ) : data?.projectProgress.length ? (
              <div className="d-flex flex-column gap-3">
                {data.projectProgress.map((p) => (
                  <Link key={p.id} to={`/projects/${p.id}`} className="d-block text-reset text-decoration-none">
                    <div className="d-flex align-items-center gap-2 mb-1">
                      <span className="nav-item__dot" style={{ background: p.color }} />
                      <span className="fw-medium truncate">{p.name}</span>
                      <span className={cn('badge-pl ms-1', `badge-pl--${PROJECT_STATUS[p.status].tone}`)}>
                        {PROJECT_STATUS[p.status].label}
                      </span>
                      <span className="ms-auto fs-sm text-muted tabular">
                        {p.done}/{p.total} · {p.progress}%
                      </span>
                    </div>
                    <ProgressBar value={p.progress} color={p.color} label={`${p.name} progress`} />
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState compact icon={<FolderKanban size={20} />} title="No projects yet" />
            )}
          </Card>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-12 col-lg-6">
          <Card title="Upcoming deadlines" actions={<CalendarClock size={16} className="text-muted" />} noBody>
            {isLoading ? (
              <div className="p-4">
                <Skeleton height={160} />
              </div>
            ) : data?.upcomingDeadlines.length ? (
              <ul className="list-unstyled mb-0">
                {data.upcomingDeadlines.map((t) => {
                  const project = typeof t.project === 'object' ? t.project : null;
                  const state = dueState(t.dueDate);
                  return (
                    <li key={t.id} className="border-bottom">
                      <Link
                        to={`/projects/${project?.id}?task=${t.id}`}
                        className="d-flex align-items-center gap-3 px-4 py-3 text-reset text-decoration-none"
                      >
                        <PriorityIcon priority={t.priority} />
                        <div className="flex-grow-1 min-w-0">
                          <div className="fw-medium truncate">{t.title}</div>
                          <div className="fs-xs text-muted truncate">
                            {project?.name} · {PRIORITY_LABEL[t.priority]}
                          </div>
                        </div>
                        <span className={cn('due', state === 'overdue' && 'is-overdue', state === 'soon' && 'is-soon')}>
                          {formatShortDate(t.dueDate)}
                        </span>
                        <Avatar user={t.assignee} size="sm" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                compact
                icon={<CalendarClock size={20} />}
                title="Nothing due in the next two weeks"
                description="Enjoy the calm."
              />
            )}
          </Card>
        </div>
        <div className="col-12 col-lg-6">
          <Card title="Recent activity">
            <ActivityFeed items={data?.recentActivity} loading={isLoading} showProject />
          </Card>
        </div>
      </div>
      {canManage && <ProjectFormModal open={creating} onClose={() => setCreating(false)} />}
    </div>
  );
}
