import { CalendarDays, MessageSquare, Paperclip } from 'lucide-react';
import { Avatar, LabelChips, PriorityIcon } from '@/components/ui/Display';
import type { Task } from '@/types';
import { PRIORITY_LABEL } from '@/utils/constants';
import { cn, dueState, formatShortDate } from '@/utils/format';

export function TaskCardContent({ task }: { task: Task }) {
  const due = dueState(task.dueDate, task.status === 'done');
  return (
    <>
      <div className="d-flex align-items-start gap-2">
        <span className="mt-1" title={`${PRIORITY_LABEL[task.priority]} priority`}>
          <PriorityIcon priority={task.priority} />
        </span>
        <span className="task-card__title flex-grow-1">{task.title}</span>
      </div>
      {task.labels.length > 0 && <LabelChips labels={task.labels} />}
      <div className="task-card__footer">
        <div className="task-card__meta">
          {task.dueDate && (
            <span className={cn('due', due === 'overdue' && 'is-overdue', due === 'soon' && 'is-soon')}>
              <CalendarDays size={12} aria-hidden /> {formatShortDate(task.dueDate)}
            </span>
          )}
          {task.commentCount > 0 && (
            <span className="d-inline-flex align-items-center gap-1" aria-label={`${task.commentCount} comments`}>
              <MessageSquare size={12} aria-hidden /> {task.commentCount}
            </span>
          )}
          {task.attachments?.length > 0 && (
            <span className="d-inline-flex align-items-center gap-1" aria-label={`${task.attachments.length} attachments`}>
              <Paperclip size={12} aria-hidden /> {task.attachments.length}
            </span>
          )}
        </div>
        <Avatar user={task.assignee} size="xs" />
      </div>
    </>
  );
}
