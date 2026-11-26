import { useQuery } from '@tanstack/react-query';
import { ListTodo, Mail } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Avatar, Badge, Card, EmptyState, ErrorState, PriorityBadge, Skeleton, StatusBadge } from '@/components/ui/Display';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage } from '@/services/api';
import { workspaceApi } from '@/services/endpoints';
import { WORKSPACE_ROLE_LABEL } from '@/utils/constants';
import { cn, dueState, formatDate, formatShortDate } from '@/utils/format';

export default function MemberProfilePage() {
  const { userId = '' } = useParams();
  const { current } = useWorkspace();
  const wsId = current!.id;
  const { data, isLoading, isError, error } = useQuery({
    queryKey: qk.member(wsId, userId),
    queryFn: () => workspaceApi.member(wsId, userId),
  });
  useBreadcrumbs([
    { label: current?.name ?? 'Workspace', to: `/w/${wsId}` },
    { label: 'Team', to: `/w/${wsId}/team` },
    { label: data?.user.name ?? 'Member' },
  ]);

  if (isError)
    return (
      <div className="page">
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  if (isLoading || !data)
    return (
      <div className="page">
        <Skeleton height={140} radius={12} />
      </div>
    );
  const open = data.tasks.filter((t) => t.status !== 'done');
  const done = data.tasks.length - open.length;

  return (
    <div className="page" style={{ maxWidth: 1100 }}>
      <Card className="mb-4">
        <div className="d-flex flex-wrap align-items-center gap-4">
          <Avatar user={data.user} size="xl" />
          <div className="flex-grow-1 min-w-0">
            <h1 className="h4 mb-1">{data.user.name}</h1>
            <div className="text-muted mb-2">{data.user.jobTitle || 'No job title'}</div>
            <div className="d-flex flex-wrap gap-2 align-items-center fs-sm">
              <Badge tone="primary">{WORKSPACE_ROLE_LABEL[data.role]}</Badge>
              <a href={`mailto:${data.user.email}`} className="d-inline-flex align-items-center gap-1">
                <Mail size={13} /> {data.user.email}
              </a>
              <span className="text-muted">· Joined {formatDate(data.joinedAt)}</span>
            </div>
            {data.user.bio && (
              <p className="mt-3 mb-0" style={{ whiteSpace: 'pre-wrap' }}>
                {data.user.bio}
              </p>
            )}
          </div>
          <div className="d-flex gap-4 text-center">
            <div>
              <div className="stat-card__value">{open.length}</div>
              <div className="fs-xs text-muted">Open</div>
            </div>
            <div>
              <div className="stat-card__value">{done}</div>
              <div className="fs-xs text-muted">Completed</div>
            </div>
          </div>
        </div>
      </Card>
      <Card title="Assigned tasks" noBody>
        {data.tasks.length === 0 ? (
          <EmptyState
            compact
            icon={<ListTodo size={20} />}
            title="No tasks assigned"
            description="Only tasks in projects you can access are shown."
          />
        ) : (
          <div className="table-scroll">
            <table className="table-pl">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Project</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {data.tasks.map((t) => {
                  const project = typeof t.project === 'object' ? t.project : null;
                  const due = dueState(t.dueDate, t.status === 'done');
                  return (
                    <tr key={t.id}>
                      <td>
                        <Link to={`/projects/${project?.id}?task=${t.id}`} className="fw-medium">
                          {t.title}
                        </Link>
                      </td>
                      <td className="text-nowrap">
                        <span className="nav-item__dot d-inline-block me-2" style={{ background: project?.color }} />
                        {project?.name}
                      </td>
                      <td>
                        <StatusBadge status={t.status} />
                      </td>
                      <td>
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td>
                        {t.dueDate ? (
                          <span className={cn('due', due === 'overdue' && 'is-overdue', due === 'soon' && 'is-soon')}>
                            {formatShortDate(t.dueDate)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
