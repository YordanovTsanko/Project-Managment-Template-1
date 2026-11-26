import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AtSign, CalendarClock, MessageSquare, RefreshCw, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router';
import { notificationApi } from '@/services/endpoints';
import type { Notification } from '@/types';
import { qk } from './queryKeys';

export const NOTIF_ICON: Record<Notification['type'], LucideIcon> = {
  'task.assigned': AtSign,
  'task.updated': RefreshCw,
  'task.due_soon': CalendarClock,
  'comment.added': MessageSquare,
  'workspace.invitation': UserPlus,
  'member.joined': Users,
};

export function useOpenNotification() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const markRead = useMutation({
    mutationFn: notificationApi.markRead,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      void qc.invalidateQueries({ queryKey: qk.unread });
    },
  });
  return (n: Notification) => {
    if (!n.readAt) markRead.mutate(n.id);
    if (n.link) navigate(n.link);
  };
}
