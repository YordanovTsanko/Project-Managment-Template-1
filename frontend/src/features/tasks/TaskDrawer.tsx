import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Avatar, ErrorState, PriorityIcon, Skeleton, StatusIcon } from '@/components/ui/Display';
import { Select } from '@/components/ui/Dropdown';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { LabelInput } from '@/components/ui/Pickers';
import { qk } from '@/hooks/queryKeys';
import { errorMessage, parseError } from '@/services/api';
import { taskApi, type TaskInput } from '@/services/endpoints';
import type { Paged, Task, TaskPriority, TaskStatus, UserRef } from '@/types';
import { PRIORITIES, STATUSES } from '@/utils/constants';
import { formatDate, fromDateInput, timeAgo, toDateInput } from '@/utils/format';
import { Attachments } from './Attachments';
import { Comments } from './Comments';

interface Props {
  taskId: string;
  projectId: string;
  members: UserRef[];
  readOnly: boolean;
  onClose: () => void;
}

export function TaskDrawer({ taskId, projectId, members, readOnly, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  useFocusTrap(ref, true, onClose);

  const { data: task, isLoading, isError, error } = useQuery({ queryKey: qk.task(taskId), queryFn: () => taskApi.get(taskId) });
  const editable = (field: string) =>
    !readOnly &&
    Boolean(task?.permissions && (task.permissions.editableFields === 'all' || task.permissions.editableFields.includes(field)));

  const update = useMutation({
    mutationFn: (patch: TaskInput) => taskApi.update(taskId, patch),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: qk.task(taskId) });
      const prev = qc.getQueryData<Task>(qk.task(taskId));
      if (prev) {
        const assignee = 'assignee' in patch ? (members.find((m) => m.id === patch.assignee) ?? null) : prev.assignee;
        qc.setQueryData<Task>(qk.task(taskId), { ...prev, ...(patch as Partial<Task>), assignee });
      }
      return { prev };
    },
    onError: (err, _p, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.task(taskId), ctx.prev);
      const e = parseError(err);
      toast.error(Object.values(e.fields)[0] ?? e.message);
    },
    onSuccess: (t) => {
      qc.setQueryData(qk.task(taskId), t);
      qc.setQueriesData<Paged<Task>>({ queryKey: qk.board(projectId) }, (old) =>
        old ? { ...old, items: old.items.map((x) => (x.id === t.id ? { ...x, ...t } : x)) } : old,
      );
      void qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      void qc.invalidateQueries({ queryKey: qk.project(projectId) });
    },
  });

  const remove = useMutation({
    mutationFn: () => taskApi.remove(taskId),
    onSuccess: () => {
      qc.setQueriesData<Paged<Task>>({ queryKey: qk.board(projectId) }, (old) =>
        old ? { ...old, items: old.items.filter((t) => t.id !== taskId) } : old,
      );
      void qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      void qc.invalidateQueries({ queryKey: qk.project(projectId) });
      toast.success('Task deleted');
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  };

  return createPortal(
    <div className="overlay overlay--drawer" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={task ? `Task: ${task.title}` : 'Task details'}
        tabIndex={-1}
        data-testid="task-drawer"
      >
        <div className="drawer__header">
          {task && <StatusIcon status={task.status} />}
          <span className="fs-sm text-muted flex-grow-1 truncate">Task details</span>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            icon={<Link2 size={15} />}
            aria-label="Copy link"
            tooltip="Copy link"
            tooltipPos="bottom"
            onClick={copyLink}
          />
          {task?.permissions?.canDelete && !readOnly && (
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon={<Trash2 size={15} />}
              aria-label="Delete task"
              tooltip="Delete task"
              tooltipPos="bottom"
              onClick={() => setConfirmDelete(true)}
            />
          )}
          <Button variant="ghost" size="sm" iconOnly icon={<X size={16} />} aria-label="Close task" onClick={onClose} data-autofocus />
        </div>
        <div className="drawer__body">
          {isError ? (
            <ErrorState message={errorMessage(error)} />
          ) : isLoading || !task ? (
            <div className="p-4 d-flex flex-column gap-3">
              <Skeleton height={28} width="70%" />
              <Skeleton height={120} />
              <Skeleton height={80} />
            </div>
          ) : (
            <div className="p-4">
              {/* Keyed by the saved value: a remote update replaces the draft. */}
              <TitleEditor
                key={task.title}
                initial={task.title}
                disabled={!editable('title')}
                onSave={(title) => update.mutate({ title })}
              />

              <dl className="prop-grid mb-4">
                <dt>Status</dt>
                <dd>
                  <Select<TaskStatus>
                    compact
                    ariaLabel="Status"
                    disabled={!editable('status')}
                    value={task.status}
                    onChange={(v) => v && v !== task.status && update.mutate({ status: v })}
                    options={STATUSES.map((s) => ({ ...s, icon: <StatusIcon status={s.value} /> }))}
                  />
                </dd>
                <dt>Priority</dt>
                <dd>
                  <Select<TaskPriority>
                    compact
                    ariaLabel="Priority"
                    disabled={!editable('priority')}
                    value={task.priority}
                    onChange={(v) => v && v !== task.priority && update.mutate({ priority: v })}
                    options={PRIORITIES.map((p) => ({ ...p, icon: <PriorityIcon priority={p.value} /> }))}
                  />
                </dd>
                <dt>Assignee</dt>
                <dd>
                  <Select
                    compact
                    searchable
                    clearable
                    ariaLabel="Assignee"
                    placeholder="Unassigned"
                    disabled={!editable('assignee')}
                    value={task.assignee?.id ?? null}
                    onChange={(v) => v !== (task.assignee?.id ?? null) && update.mutate({ assignee: v })}
                    options={members.map((m) => ({ value: m.id, label: m.name, icon: <Avatar user={m} size="xs" /> }))}
                  />
                </dd>
                <dt>Start date</dt>
                <dd>
                  <input
                    type="date"
                    className="input-pl"
                    style={{ minHeight: 30, paddingBlock: 3 }}
                    aria-label="Start date"
                    disabled={!editable('startDate')}
                    value={toDateInput(task.startDate)}
                    onChange={(e) => update.mutate({ startDate: fromDateInput(e.target.value) })}
                  />
                </dd>
                <dt>Due date</dt>
                <dd>
                  <input
                    type="date"
                    className="input-pl"
                    style={{ minHeight: 30, paddingBlock: 3 }}
                    aria-label="Due date"
                    disabled={!editable('dueDate')}
                    value={toDateInput(task.dueDate)}
                    onChange={(e) => update.mutate({ dueDate: fromDateInput(e.target.value) })}
                  />
                </dd>
                <dt>Labels</dt>
                <dd>
                  {editable('labels') ? (
                    <LabelInput value={task.labels} onChange={(labels) => update.mutate({ labels })} />
                  ) : task.labels.length ? (
                    <span className="d-flex flex-wrap gap-1">
                      {task.labels.map((l) => (
                        <span key={l} className="label-chip">
                          {l}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="text-faint">None</span>
                  )}
                </dd>
                <dt>Created by</dt>
                <dd className="d-flex align-items-center gap-2">
                  <Avatar user={task.creator} size="xs" /> {task.creator?.name}
                  <span className="text-faint fs-xs">· {formatDate(task.createdAt)}</span>
                </dd>
                <dt>Updated</dt>
                <dd className="text-muted">{timeAgo(task.updatedAt)}</dd>
              </dl>

              <section className="mb-4" aria-labelledby="desc-heading">
                <h3 id="desc-heading" className="section-title">
                  Description
                </h3>
                {editable('description') ? (
                  <DescriptionEditor
                    key={task.description}
                    initial={task.description}
                    saving={update.isPending}
                    onSave={(description) => update.mutate({ description })}
                  />
                ) : (
                  <p className="mb-0" style={{ whiteSpace: 'pre-wrap' }}>
                    {task.description || <span className="text-faint">No description</span>}
                  </p>
                )}
              </section>

              <Attachments task={task} canManage={Boolean(task.permissions?.canManage)} readOnly={readOnly} />
              <div className="divider" />
              <Comments taskId={task.id} canModerate={Boolean(task.permissions?.canManage)} />
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete task?"
        message={`“${task?.title}” and its comments will be permanently deleted.`}
        confirmLabel="Delete task"
        loading={remove.isPending}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
      />
    </div>,
    document.body,
  );
}

function TitleEditor({ initial, disabled, onSave }: { initial: string; disabled: boolean; onSave: (v: string) => void }) {
  const [title, setTitle] = useState(initial);
  const save = () => {
    const v = title.trim();
    if (v === initial) return;
    if (v.length < 2) {
      toast.error('Title must be at least 2 characters');
      return setTitle(initial);
    }
    onSave(v);
  };
  return (
    <>
      <label className="visually-hidden" htmlFor="task-title">
        Title
      </label>
      <input
        id="task-title"
        className="inline-edit mb-4"
        value={title}
        disabled={disabled}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        maxLength={200}
      />
    </>
  );
}

function DescriptionEditor({ initial, saving, onSave }: { initial: string; saving: boolean; onSave: (v: string) => void }) {
  const [description, setDescription] = useState(initial);
  return (
    <>
      <textarea
        className="input-pl input-pl--textarea"
        rows={5}
        value={description}
        placeholder="Add a description…"
        onChange={(e) => setDescription(e.target.value)}
        aria-label="Description"
        maxLength={10_000}
      />
      {description !== initial && (
        <div className="d-flex justify-content-end gap-2 mt-2">
          <Button size="sm" onClick={() => setDescription(initial)}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" loading={saving} onClick={() => onSave(description.trim())}>
            Save description
          </Button>
        </div>
      )}
    </>
  );
}
