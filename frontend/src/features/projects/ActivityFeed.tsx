import { Activity as ActivityIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Avatar, EmptyState, Skeleton } from '@/components/ui/Display';
import type { Activity } from '@/types';
import { timeAgo } from '@/utils/format';

export function ActivityFeed({
  items,
  loading,
  showProject,
  emptyText = 'Activity will show up here as your team works.',
}: {
  items?: Activity[];
  loading?: boolean;
  showProject?: boolean;
  emptyText?: string;
}) {
  if (loading) {
    return (
      <div className="d-flex flex-column gap-3" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="d-flex gap-3 align-items-center">
            <Skeleton width={28} height={28} radius={14} />
            <Skeleton height={14} />
          </div>
        ))}
      </div>
    );
  }
  if (!items?.length) return <EmptyState compact icon={<ActivityIcon size={20} />} title="No activity yet" description={emptyText} />;
  return (
    <ul className="activity-list" data-testid="activity-list">
      {items.map((a) => {
        const project = a.project && typeof a.project === 'object' ? a.project : null;
        return (
          <li key={a.id}>
            <Avatar user={a.actor} size="sm" />
            <div className="activity-list__text">
              <strong>{a.actor?.name ?? 'Someone'}</strong> {a.message}
              {showProject && project && (
                <>
                  {' '}
                  in{' '}
                  <Link to={`/projects/${project.id}`} className="fw-medium">
                    {project.name}
                  </Link>
                </>
              )}
            </div>
            <time className="activity-list__time" dateTime={a.createdAt} title={new Date(a.createdAt).toLocaleString()}>
              {timeAgo(a.createdAt)}
            </time>
          </li>
        );
      })}
    </ul>
  );
}
