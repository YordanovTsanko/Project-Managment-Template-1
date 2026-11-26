import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, Pagination, SkeletonList } from '@/components/ui/Display';
import { qk } from '@/hooks/queryKeys';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { useOpenNotification } from '@/hooks/useOpenNotification';
import { NotificationItem } from '@/layouts/NotificationsMenu';
import { errorMessage } from '@/services/api';
import { notificationApi } from '@/services/endpoints';

export default function NotificationsPage() {
  useBreadcrumbs([{ label: 'Notifications' }]);
  const qc = useQueryClient();
  const open = useOpenNotification();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const params = { unread: unreadOnly, page, limit: 20 };
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: qk.notifications(params),
    queryFn: () => notificationApi.list(params),
    placeholderData: keepPreviousData,
  });
  const markAll = useMutation({
    mutationFn: notificationApi.markAllRead,
    onSuccess: () => {
      qc.setQueryData(qk.unread, { unread: 0 });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
  const unread = Number(data?.meta.unread ?? 0);

  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <div className="page__header">
        <div>
          <h1 className="page__title">Notifications</h1>
          <p className="page__subtitle">{unread} unread</p>
        </div>
        <div className="d-flex gap-2 align-items-center">
          <div className="segmented" role="group" aria-label="Filter notifications">
            <button type="button" aria-pressed={!unreadOnly} onClick={() => (setUnreadOnly(false), setPage(1))}>
              All
            </button>
            <button type="button" aria-pressed={unreadOnly} onClick={() => (setUnreadOnly(true), setPage(1))}>
              Unread
            </button>
          </div>
          <Button icon={<CheckCheck size={15} />} disabled={!unread} loading={markAll.isPending} onClick={() => markAll.mutate()}>
            Mark all read
          </Button>
        </div>
      </div>
      {isError ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <SkeletonList rows={6} height={60} />
      ) : !data?.items.length ? (
        <div className="card-pl">
          <EmptyState
            icon={<Bell size={22} />}
            title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
            description="You’ll be notified about assignments, comments, deadlines and invitations."
          />
        </div>
      ) : (
        <div className="card-pl">
          <div className="p-2" role="menu" aria-label="Notifications" data-testid="notifications-list">
            {data.items.map((n) => (
              <NotificationItem key={n.id} n={n} onOpen={open} />
            ))}
          </div>
          <Pagination {...data.meta} onPage={setPage} />
        </div>
      )}
    </div>
  );
}
