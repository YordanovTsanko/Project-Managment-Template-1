import { arrayMove } from '@dnd-kit/sortable';
import type { Task, TaskStatus } from '@/types';

export type Columns = Record<TaskStatus, Task[]>;
export const STATUS_IDS: TaskStatus[] = ['todo', 'in_progress', 'in_review', 'done'];

/** Groups tasks into Kanban columns ordered by their persisted position. */
export function group(tasks: Task[]): Columns {
  const cols: Columns = { todo: [], in_progress: [], in_review: [], done: [] };
  for (const t of [...tasks].sort((a, b) => a.position - b.position)) cols[t.status].push(t);
  return cols;
}

export interface Drop {
  status: TaskStatus;
  list: Task[];
  prevTaskId: string | null;
  nextTaskId: string | null;
  unchanged: boolean;
}

/**
 * Resolves where a dragged task ended up. `columns` is the live drag state
 * (cross-column moves already applied by onDragOver); `original` is the
 * persisted layout. Returns the neighbours the API needs to compute a position.
 */
export function resolveDrop(columns: Columns, original: Columns, id: string, overId: string): Drop | null {
  const status = STATUS_IDS.find((s) => columns[s].some((t) => t.id === id));
  if (!status) return null;
  let list = columns[status];
  const oldIndex = list.findIndex((t) => t.id === id);
  const overIndex = list.findIndex((t) => t.id === overId);
  if (overIndex >= 0 && overIndex !== oldIndex) list = arrayMove(list, oldIndex, overIndex);

  const idx = list.findIndex((t) => t.id === id);
  const prevTaskId = list[idx - 1]?.id ?? null;
  const nextTaskId = list[idx + 1]?.id ?? null;

  const originalStatus = STATUS_IDS.find((s) => original[s].some((t) => t.id === id));
  const origList = originalStatus ? original[originalStatus] : [];
  const origIdx = origList.findIndex((t) => t.id === id);
  const unchanged =
    originalStatus === status && (origList[origIdx - 1]?.id ?? null) === prevTaskId && (origList[origIdx + 1]?.id ?? null) === nextTaskId;
  return { status, list, prevTaskId, nextTaskId, unchanged };
}
