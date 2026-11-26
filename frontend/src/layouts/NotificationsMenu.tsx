import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router';
import { NOTIF_ICON, useOpenNotification } from '@/hooks/useOpenNotification';
import { Menu } from '@/components/ui/Dropdown';
import { Button } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/Display';
import { qk } from '@/hooks/queryKeys';
import { notificationApi } from '@/services/endpoints';
import type { Notification } from '@/types';
import { cn, timeAgo } from '@/utils/format';

export function NotificationItem({ n, onOpen }: { n: Notification; onOpen: (n: Notification) => void }) {
  const Icon = NOTIF_ICON[n.type] ?? Bell;
  return (
    <button type="button" role="menuitem" className={cn('notif', !n.readAt && 'is-unread')} onClick={() => onOpen(n)}>
      <span className="notif__icon">
        <Icon size={15} />
      </span>
      <span className="flex-grow-1 min-w-0">
        <span className="notif__title d-block">{n.title}</span>
        {n.message && <span className="notif__msg d-block">{n.message}</span>}
        <span className="fs-xs text-faint">{timeAgo(n.createdAt)}</span>
      </span>
      {!n.readAt && <span className="notif__dot" aria-label="Unread" />}
    </button>
  );
}

export function NotificationsMenu() {
  const qc = useQueryClient();
  const open = useOpenNotification();
  const { data: unread } = useQuery({ queryKey: qk.unread, queryFn: notificationApi.unreadCount, refetchOnWindowFocus: true });
  const list = useQuery({ queryKey: qk.notifications({ page: 1, limit: 8 }), queryFn: () => notificationApi.list({ page: 1, limit: 8 }) });
  const markAll = useMutation({
    mutationFn: notificationApi.markAllRead,
    onSuccess: () => {
      qc.setQueryData(qk.unread, { unread: 0 });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
  const count = unread?.unread ?? 0;

  return (
    <Menu
      align="end"
      wide
      label="Notifications"
      trigger={(p) => (
        <span className="position-relative d-inline-flex">
          <Button
            {...p}
            variant="ghost"
            iconOnly
            icon={<Bell size={18} />}
            aria-label={`Notifications${count ? `, ${count} unread` : ''}`}
            tooltip="Notifications"
            tooltipPos="bottom"
            data-testid="notifications-button"
          />
          <UnreadBadge />
        </span>
      )}
    >
      {(close) => (
        <div>
          <div className="d-flex align-items-center justify-content-between px-2 py-1">
            <strong className="fs-sm">Notifications</strong>
            <Button
              size="sm"
              variant="ghost"
              icon={<CheckCheck size={14} />}
              disabled={!count}
              loading={markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              Mark all read
            </Button>
          </div>
          <div className="dd__divider" />
          {list.isLoading ? (
            <div className="p-2 d-flex flex-column gap-2">
              <Skeleton height={44} />
              <Skeleton height={44} />
            </div>
          ) : list.data?.items.length ? (
            list.data.items.map((n) => (
              <NotificationItem
                key={n.id}
                n={n}
                onOpen={(x) => {
                  close();
                  open(x);
                }}
              />
            ))
          ) : (
            <EmptyState
              compact
              icon={<Bell size={20} />}
              title="You're all caught up"
              description="New assignments, comments and updates will appear here."
            />
          )}
          <div className="dd__divider" />
          <Link to="/notifications" className="dd__item justify-content-center fs-sm" role="menuitem" onClick={close}>
            View all notifications
          </Link>
        </div>
      )}
    </Menu>
  );
}

/** Small unread badge positioned on the bell (rendered separately to keep the button accessible). */
export function UnreadBadge() {
  const { data } = useQuery({ queryKey: qk.unread, queryFn: notificationApi.unreadCount });
  if (!data?.unread) return null;
  return (
    <span className="count-badge" aria-hidden>
      {data.unread > 99 ? '99+' : data.unread}
    </span>
  );
}
