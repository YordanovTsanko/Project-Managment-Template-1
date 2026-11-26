import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Avatar, PriorityIcon, StatusIcon } from '@/components/ui/Display';
import { Select } from '@/components/ui/Dropdown';
import { Field, FormErrorSummary, TextArea, TextInput } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { LabelInput } from '@/components/ui/Pickers';
import { qk } from '@/hooks/queryKeys';
import { parseError } from '@/services/api';
import { taskApi } from '@/services/endpoints';
import type { Paged, Task, TaskPriority, TaskStatus, UserRef } from '@/types';
import { PRIORITIES, STATUSES } from '@/utils/constants';
import { fromDateInput } from '@/utils/format';

const taskSchema = z
  .object({
    title: z.string().trim().min(2, 'Title must be at least 2 characters').max(200, 'Title must be at most 200 characters'),
    description: z.string().trim().max(10_000, 'Description is too long'),
    status: z.enum(['todo', 'in_progress', 'in_review', 'done']),
    priority: z.enum(['low', 'medium', 'high', 'urgent']),
    assignee: z.string().nullable(),
    startDate: z.string(),
    dueDate: z.string(),
    labels: z.array(z.string().max(30, 'Labels can be at most 30 characters')).max(10, 'At most 10 labels'),
  })
  .refine((v) => !v.startDate || !v.dueDate || v.startDate <= v.dueDate, {
    path: ['dueDate'],
    message: 'Due date must be on or after the start date',
  });
type TaskValues = z.infer<typeof taskSchema>;

interface Props {
  open: boolean;
  onClose: () => void;
  projectId: string;
  members: UserRef[];
  defaultStatus?: TaskStatus;
  defaultDue?: string;
}

export function TaskFormModal(props: Props) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={props.open} onClose={props.onClose} size="lg" title="New task" busy={busy}>
      <TaskForm {...props} onBusy={setBusy} />
    </Modal>
  );
}

function TaskForm({
  onClose,
  projectId,
  members,
  defaultStatus = 'todo',
  defaultDue = '',
  onBusy,
}: Props & { onBusy: (b: boolean) => void }) {
  const qc = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<TaskValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: '',
      description: '',
      status: defaultStatus,
      priority: 'medium',
      assignee: null,
      startDate: '',
      dueDate: defaultDue,
      labels: [],
    },
  });

  const create = useMutation({
    mutationFn: (v: TaskValues) =>
      taskApi.create(projectId, {
        ...v,
        startDate: fromDateInput(v.startDate),
        dueDate: fromDateInput(v.dueDate),
        assignee: v.assignee || null,
      }),
    onMutate: () => onBusy(true),
    onSettled: () => onBusy(false),
    onSuccess: (task) => {
      qc.setQueriesData<Paged<Task>>({ queryKey: qk.board(projectId) }, (old) =>
        old && !old.items.some((t) => t.id === task.id) ? { ...old, items: [...old.items, task] } : old,
      );
      void qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      void qc.invalidateQueries({ queryKey: qk.project(projectId) });
      toast.success('Task created');
      onClose();
    },
    onError: (err) => {
      const e = parseError(err);
      Object.entries(e.fields).forEach(([k, m]) => setError(k.split('.')[0] as keyof TaskValues, { message: m }));
      setServerError(e.message);
    },
  });

  return (
    <form noValidate onSubmit={handleSubmit((v) => create.mutateAsync(v).catch(() => undefined))} aria-label="Create task">
      <TextInput label="Title" placeholder="What needs to be done?" autoFocus error={errors.title?.message} {...register('title')} />
      <TextArea
        label="Description"
        rows={4}
        placeholder="Add details, acceptance criteria, links…"
        error={errors.description?.message}
        {...register('description')}
      />
      <div className="row g-3">
        <div className="col-6 col-md-3">
          <Field label="Status" htmlFor="task-status">
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select<TaskStatus>
                  id="task-status"
                  value={field.value}
                  onChange={(v) => field.onChange(v ?? 'todo')}
                  options={STATUSES.map((s) => ({ ...s, icon: <StatusIcon status={s.value} /> }))}
                />
              )}
            />
          </Field>
        </div>
        <div className="col-6 col-md-3">
          <Field label="Priority" htmlFor="task-priority">
            <Controller
              control={control}
              name="priority"
              render={({ field }) => (
                <Select<TaskPriority>
                  id="task-priority"
                  value={field.value}
                  onChange={(v) => field.onChange(v ?? 'medium')}
                  options={PRIORITIES.map((p) => ({ ...p, icon: <PriorityIcon priority={p.value} /> }))}
                />
              )}
            />
          </Field>
        </div>
        <div className="col-12 col-md-6">
          <Field label="Assignee" htmlFor="task-assignee" error={errors.assignee?.message}>
            <Controller
              control={control}
              name="assignee"
              render={({ field }) => (
                <Select
                  id="task-assignee"
                  searchable
                  clearable
                  invalid={Boolean(errors.assignee)}
                  placeholder="Unassigned"
                  value={field.value}
                  onChange={field.onChange}
                  options={members.map((m) => ({ value: m.id, label: m.name, icon: <Avatar user={m} size="xs" /> }))}
                />
              )}
            />
          </Field>
        </div>
        <div className="col-6">
          <TextInput type="date" label="Start date" error={errors.startDate?.message} {...register('startDate')} />
        </div>
        <div className="col-6">
          <TextInput type="date" label="Due date" error={errors.dueDate?.message} {...register('dueDate')} />
        </div>
      </div>
      <Field label="Labels" htmlFor="task-labels" error={errors.labels?.message} hint="Press Enter to add a label.">
        <Controller
          control={control}
          name="labels"
          render={({ field }) => (
            <LabelInput id="task-labels" value={field.value} onChange={field.onChange} invalid={Boolean(errors.labels)} />
          )}
        />
      </Field>
      <div className="d-flex justify-content-end gap-2">
        <Button onClick={onClose} disabled={create.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Create task
        </Button>
      </div>
      <FormErrorSummary
        errors={[
          errors.title?.message,
          errors.description?.message,
          errors.assignee?.message,
          errors.dueDate?.message,
          errors.labels?.message,
        ]}
        serverError={serverError}
      />
    </form>
  );
}
