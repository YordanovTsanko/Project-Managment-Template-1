import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { Task } from '@/types';
import { cn } from '@/utils/format';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Month calendar of tasks placed on their due date. */
export function CalendarView({
  tasks,
  onOpen,
  onCreate,
}: {
  tasks: Task[];
  onOpen: (id: string) => void;
  onCreate?: (date: string) => void;
}) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [expanded, setExpanded] = useState<string | null>(null);
  const small = useMediaQuery('(max-width: 767.98px)');
  const perDay = small ? 2 : 3;

  const days = useMemo(
    () => eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) }),
    [month],
  );
  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const key = format(parseISO(t.dueDate), 'yyyy-MM-dd');
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    for (const list of map.values()) list.sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'));
    return map;
  }, [tasks]);
  const undated = tasks.filter((t) => !t.dueDate).length;
  const inMonth = tasks.filter((t) => t.dueDate && isSameMonth(parseISO(t.dueDate), month)).length;
  const today = new Date();

  return (
    <div className="card-pl" data-testid="calendar-view">
      <div className="d-flex flex-wrap align-items-center gap-2 p-3 border-bottom">
        <h2 className="h6 mb-0 me-2" aria-live="polite">
          {format(month, 'MMMM yyyy')}
        </h2>
        <span className="fs-xs text-muted">
          {inMonth} due this month{undated ? ` · ${undated} without a due date` : ''}
        </span>
        <div className="ms-auto d-flex gap-1">
          <Button size="sm" onClick={() => setMonth(startOfMonth(new Date()))}>
            Today
          </Button>
          <Button
            size="sm"
            iconOnly
            icon={<ChevronLeft size={15} />}
            aria-label="Previous month"
            onClick={() => setMonth((m) => subMonths(m, 1))}
          />
          <Button
            size="sm"
            iconOnly
            icon={<ChevronRight size={15} />}
            aria-label="Next month"
            onClick={() => setMonth((m) => addMonths(m, 1))}
          />
        </div>
      </div>
      <div className="calendar">
        <div className="calendar__head" aria-hidden>
          {WEEKDAYS.map((d) => (
            <div key={d}>{small ? d[0] : d}</div>
          ))}
        </div>
        <div className="calendar__grid" role="grid" aria-label={`Tasks in ${format(month, 'MMMM yyyy')}`}>
          {days.map((day) => {
            const key = format(day, 'yyyy-MM-dd');
            const list = byDay.get(key) ?? [];
            const isOpen = expanded === key;
            const visible = isOpen ? list : list.slice(0, perDay);
            return (
              <div
                key={key}
                role="gridcell"
                aria-label={`${format(day, 'EEEE, MMMM d')}: ${list.length} tasks`}
                className={cn('calendar__day', !isSameMonth(day, month) && 'is-outside', isSameDay(day, today) && 'is-today')}
                data-date={key}
              >
                <div className="d-flex align-items-center justify-content-between">
                  <span className="calendar__num">{format(day, 'd')}</span>
                  {onCreate && !small && (
                    <button
                      type="button"
                      className="btn p-0 border-0 text-faint calendar-add"
                      aria-label={`Add task due ${format(day, 'MMM d')}`}
                      onClick={() => onCreate(key)}
                      style={{ lineHeight: 0 }}
                    >
                      <Plus size={13} />
                    </button>
                  )}
                </div>
                {visible.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={cn('calendar__task', `priority-${t.priority}`, t.status === 'done' && 'is-done')}
                    onClick={() => onOpen(t.id)}
                    title={t.title}
                  >
                    {t.title}
                  </button>
                ))}
                {list.length > perDay && (
                  <button type="button" className="calendar__more" onClick={() => setExpanded(isOpen ? null : key)}>
                    {isOpen ? 'Show less' : `+${list.length - perDay} more`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
