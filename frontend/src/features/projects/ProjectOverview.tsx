import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2, ListTodo } from 'lucide-react';
import { Avatar, Card, EmptyState, PriorityBadge, ProgressBar, Skeleton, StatusIcon } from '@/components/ui/Display';
import { qk } from '@/hooks/queryKeys';
import { projectApi } from '@/services/endpoints';
import type { Activity, Project, Task } from '@/types';
import { STATUSES } from '@/utils/constants';
import { cn, dueState, formatDate, formatShortDate } from '@/utils/format';
import { ActivityFeed } from './ActivityFeed';

export function ProjectOverview({
  project,
  tasks,
  activity,
  activityLoading,
  onOpenTask,
}: {
  project: Project;
  tasks: Task[];
  activity?: Activity[];
  activityLoading: boolean;
  onOpenTask: (id: string) => void;
}) {
  const stats = useQuery({ queryKey: qk.projectStats(project.id), queryFn: () => projectApi.stats(project.id) });
  const upcoming = tasks
    .filter((t) => t.dueDate && t.status !== 'done')
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    .slice(0, 6);
  const total = project.taskStats.total;

  return (
    <div className="row g-3">
      <div className="col-12 col-xl-8 d-flex flex-column gap-3">
        <Card title="About this project">
          <p className="mb-4" style={{ whiteSpace: 'pre-wrap' }}>
            {project.description || <span className="text-muted">No description yet.</span>}
          </p>
          <dl className="prop-grid mb-0">
            <dt>Owner</dt>
            <dd className="d-flex align-items-center gap-2">
              <Avatar user={project.owner} size="xs" /> {project.owner.name}
            </dd>
            <dt>Start date</dt>
            <dd>{formatDate(project.startDate)}</dd>
            <dt>Due date</dt>
            <dd>{formatDate(project.dueDate)}</dd>
            <dt>Created</dt>
            <dd>{formatDate(project.createdAt)}</dd>
          </dl>
        </Card>
        <div className="row g-3">
          {[
            { label: 'Total tasks', value: total, icon: <ListTodo size={16} /> },
            { label: 'Completed', value: project.taskStats.done, icon: <CheckCircle2 size={16} /> },
            { label: 'Open', value: total - project.taskStats.done, icon: <CalendarClock size={16} /> },
            { label: 'Overdue', value: project.taskStats.overdue, icon: <AlertTriangle size={16} /> },
          ].map((s) => (
            <div className="col-6 col-md-3" key={s.label}>
              <div className="card-pl stat-card">
                <div className="stat-card__top">
                  {s.label}
                  <span className="stat-card__icon">{s.icon}</span>
                </div>
                <div className="stat-card__value">{s.value}</div>
              </div>
            </div>
          ))}
        </div>
        <Card title="Status breakdown">
          {total === 0 ? (
            <EmptyState compact title="No tasks yet" />
          ) : (
            <div className="d-flex flex-column gap-3">
              {STATUSES.map((s) => {
                const n = stats.data?.byStatus[s.value] ?? 0;
                return (
                  <div key={s.value} className={`status-${s.value}`}>
                    <div className="d-flex align-items-center gap-2 mb-1 fs-sm">
                      <StatusIcon status={s.value} /> {s.label}
                      <span className="ms-auto tabular text-muted">{n}</span>
                    </div>
                    <ProgressBar value={total ? (n / total) * 100 : 0} color="var(--c)" label={`${s.label} share`} />
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        <Card title="Recent activity">
          <ActivityFeed items={activity?.slice(0, 8)} loading={activityLoading} />
        </Card>
      </div>
      <div className="col-12 col-xl-4 d-flex flex-column gap-3">
        <Card title="Upcoming deadlines" noBody>
          {upcoming.length ? (
            <ul className="list-unstyled mb-0">
              {upcoming.map((t) => {
                const due = dueState(t.dueDate);
                return (
                  <li key={t.id} className="border-bottom">
                    <button
                      type="button"
                      className="d-flex align-items-center gap-2 w-100 px-4 py-3 border-0 bg-transparent text-start"
                      onClick={() => onOpenTask(t.id)}
                    >
                      <StatusIcon status={t.status} />
                      <span className="flex-grow-1 min-w-0 truncate fw-medium">{t.title}</span>
                      <span className={cn('due', due === 'overdue' && 'is-overdue', due === 'soon' && 'is-soon')}>
                        {formatShortDate(t.dueDate)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState compact icon={<CalendarClock size={20} />} title="No upcoming deadlines" />
          )}
        </Card>
        <Card title="Workload">
          {stats.isLoading ? (
            <Skeleton height={120} />
          ) : stats.data?.workload.length ? (
            <div className="d-flex flex-column gap-3">
              {stats.data.workload.map((w) => (
                <div key={w.user.id} className="d-flex align-items-center gap-2">
                  <Avatar user={{ name: w.user.name, avatar: w.user.avatar }} size="sm" />
                  <div className="flex-grow-1 min-w-0">
                    <div className="d-flex fs-sm">
                      <span className="truncate">{w.user.name}</span>
                      <span className="ms-auto text-muted tabular">
                        {w.open} open · {w.done} done
                      </span>
                    </div>
                    <ProgressBar value={w.open + w.done ? (w.done / (w.open + w.done)) * 100 : 0} label={`${w.user.name} completion`} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState compact title="No assigned tasks yet" />
          )}
        </Card>
        <Card title="Open tasks by priority">
          <div className="d-flex flex-wrap gap-2">
            {(['urgent', 'high', 'medium', 'low'] as const).map((p) => (
              <span key={p} className="d-inline-flex align-items-center gap-1">
                <PriorityBadge priority={p} />
                <strong className="tabular fs-sm">{stats.data?.byPriority[p] ?? 0}</strong>
              </span>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
