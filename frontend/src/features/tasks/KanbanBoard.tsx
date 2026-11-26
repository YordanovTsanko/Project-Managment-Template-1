import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { StatusIcon } from '@/components/ui/Display';
import { qk } from '@/hooks/queryKeys';
import { errorMessage } from '@/services/api';
import { taskApi } from '@/services/endpoints';
import type { Paged, Task, TaskStatus } from '@/types';
import { STATUSES } from '@/utils/constants';
import { cn } from '@/utils/format';
import { TaskCardContent } from './TaskCard';

import { group, resolveDrop, STATUS_IDS, type Columns } from './boardLogic';

const SortableCard = memo(function SortableCard({
  task,
  onOpen,
  disabled,
}: {
  task: Task;
  onOpen: (id: string) => void;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { status: task.status },
    disabled,
  });
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    listeners?.onKeyDown?.(e);
    if (e.key === 'Enter' && !e.defaultPrevented) onOpen(task.id);
  };
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('task-card', isDragging && 'is-dragging')}
      {...attributes}
      {...listeners}
      onKeyDown={onKeyDown}
      onClick={() => onOpen(task.id)}
      aria-label={`${task.title}. Press Enter to open, Space to pick up and move.`}
      data-testid="task-card"
      data-task-id={task.id}
    >
      <TaskCardContent task={task} />
    </div>
  );
});

function Column({
  status,
  label,
  tasks,
  onOpen,
  onAdd,
  canAdd,
  disabled,
}: {
  status: TaskStatus;
  label: string;
  tasks: Task[];
  onOpen: (id: string) => void;
  onAdd: () => void;
  canAdd: boolean;
  disabled: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section className="board-col" aria-label={`${label} column`} data-testid={`column-${status}`}>
      <header className="board-col__header">
        <StatusIcon status={status} />
        <span>{label}</span>
        <span className="board-col__count tabular">{tasks.length}</span>
        {canAdd && (
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            className="ms-auto"
            icon={<Plus size={15} />}
            aria-label={`Add task to ${label}`}
            tooltip="Add task"
            onClick={onAdd}
          />
        )}
      </header>
      <SortableContext id={status} items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={cn('board-col__list', isOver && 'is-over')} data-testid={`dropzone-${status}`}>
          {tasks.map((t) => (
            <SortableCard key={t.id} task={t} onOpen={onOpen} disabled={disabled} />
          ))}
          {tasks.length === 0 && <div className="board-col__empty">Drop tasks here</div>}
        </div>
      </SortableContext>
    </section>
  );
}

interface Props {
  projectId: string;
  tasks: Task[];
  canCreate: boolean;
  readOnly: boolean;
  onOpen: (taskId: string) => void;
  onAdd: (status: TaskStatus) => void;
}

export function KanbanBoard({ projectId, tasks, canCreate, readOnly, onOpen, onAdd }: Props) {
  const qc = useQueryClient();
  const [columns, setColumns] = useState<Columns>(() => group(tasks));
  const [activeId, setActiveId] = useState<string | null>(null);
  const dragging = useRef(false);
  const justDropped = useRef(false);

  // Sync from server/cache whenever we are not mid-drag.
  useEffect(() => {
    if (!dragging.current) setColumns(group(tasks));
  }, [tasks]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const findColumn = (id: string, cols: Columns): TaskStatus | null => {
    if ((STATUS_IDS as string[]).includes(id)) return id as TaskStatus;
    return STATUS_IDS.find((s) => cols[s].some((t) => t.id === id)) ?? null;
  };

  const move = useMutation({
    mutationFn: (vars: { id: string; status: TaskStatus; prevTaskId: string | null; nextTaskId: string | null }) =>
      taskApi.move(vars.id, { status: vars.status, prevTaskId: vars.prevTaskId, nextTaskId: vars.nextTaskId }),
    onMutate: async (vars) => {
      await qc.cancelQueries({ queryKey: qk.board(projectId) });
      const snapshot = qc.getQueriesData<Paged<Task>>({ queryKey: qk.board(projectId) });
      // Optimistic: place the task between its neighbours locally.
      qc.setQueriesData<Paged<Task>>({ queryKey: qk.board(projectId) }, (old) => {
        if (!old) return old;
        const prev = old.items.find((t) => t.id === vars.prevTaskId)?.position;
        const next = old.items.find((t) => t.id === vars.nextTaskId)?.position;
        const position =
          prev !== undefined && next !== undefined
            ? (prev + next) / 2
            : prev !== undefined
              ? prev + 1024
              : next !== undefined
                ? next - 1024
                : 1024;
        return { ...old, items: old.items.map((t) => (t.id === vars.id ? { ...t, status: vars.status, position } : t)) };
      });
      return { snapshot };
    },
    onError: (err, _vars, ctx) => {
      ctx?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data));
      toast.error(`Could not move task: ${errorMessage(err)}`);
    },
    onSuccess: (task) => {
      qc.setQueriesData<Paged<Task>>({ queryKey: qk.board(projectId) }, (old) =>
        old ? { ...old, items: old.items.map((t) => (t.id === task.id ? task : t)) } : old,
      );
      void qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      void qc.invalidateQueries({ queryKey: qk.project(projectId) });
      void qc.invalidateQueries({ queryKey: qk.task(task.id) });
    },
  });

  const onDragStart = (e: DragStartEvent) => {
    dragging.current = true;
    setActiveId(String(e.active.id));
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setColumns((cols) => {
      const from = findColumn(String(active.id), cols);
      const to = findColumn(String(over.id), cols);
      if (!from || !to || from === to) return cols;
      const item = cols[from].find((t) => t.id === active.id)!;
      const overIndex = cols[to].findIndex((t) => t.id === over.id);
      const index = overIndex >= 0 ? overIndex : cols[to].length;
      return {
        ...cols,
        [from]: cols[from].filter((t) => t.id !== active.id),
        [to]: [...cols[to].slice(0, index), { ...item, status: to }, ...cols[to].slice(index)],
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    dragging.current = false;
    setActiveId(null);
    justDropped.current = true;
    setTimeout(() => (justDropped.current = false), 80);
    if (!over) return setColumns(group(tasks));

    const id = String(active.id);
    const drop = resolveDrop(columns, group(tasks), id, String(over.id));
    if (!drop) return;
    setColumns((c) => ({ ...c, [drop.status]: drop.list }));
    if (drop.unchanged) return;
    move.mutate({ id, status: drop.status, prevTaskId: drop.prevTaskId, nextTaskId: drop.nextTaskId });
  };

  const open = (id: string) => {
    if (!justDropped.current) onOpen(id);
  };
  const active = activeId ? byId.get(activeId) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        dragging.current = false;
        setActiveId(null);
        setColumns(group(tasks));
      }}
    >
      <div className="board" data-testid="kanban-board">
        {STATUSES.map((s) => (
          <Column
            key={s.value}
            status={s.value}
            label={s.label}
            tasks={columns[s.value]}
            onOpen={open}
            onAdd={() => onAdd(s.value)}
            canAdd={canCreate && !readOnly}
            disabled={readOnly}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
        {active ? (
          <div className="task-card is-overlay">
            <TaskCardContent task={active} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
