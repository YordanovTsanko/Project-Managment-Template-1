import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceMembers } from '@/hooks/useWorkspaceMembers';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { Avatar } from '@/components/ui/Display';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Dropdown';
import { Field, FormErrorSummary, TextArea, TextInput } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { ColorPicker } from '@/components/ui/Pickers';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { parseError } from '@/services/api';
import { projectApi } from '@/services/endpoints';
import type { Project, ProjectStatus } from '@/types';
import { PROJECT_STATUSES } from '@/utils/constants';
import { fromDateInput, toDateInput } from '@/utils/format';

const schema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name must be at most 80 characters'),
    description: z.string().trim().max(2000, 'Description is too long'),
    color: z.string(),
    status: z.enum(['planning', 'active', 'on_hold', 'completed']),
    startDate: z.string(),
    dueDate: z.string(),
    memberIds: z.array(z.string()),
  })
  .refine((v) => !v.startDate || !v.dueDate || v.startDate <= v.dueDate, {
    path: ['dueDate'],
    message: 'Due date must be on or after the start date',
  });
type Values = z.infer<typeof schema>;

export function ProjectFormModal({ open, onClose, project }: { open: boolean; onClose: () => void; project?: Project }) {
  const { current } = useWorkspace();
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={project ? 'Edit project' : 'New project'}
      description={project ? undefined : `Create a project in ${current?.name}.`}
      busy={busy}
    >
      {/* The form mounts fresh each time the modal opens, so it always starts from the current values. */}
      <ProjectForm project={project} onClose={onClose} onBusy={setBusy} />
    </Modal>
  );
}

function ProjectForm({ project, onClose, onBusy }: { project?: Project; onClose: () => void; onBusy: (b: boolean) => void }) {
  const { current } = useWorkspace();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const members = useWorkspaceMembers(project?.workspace ?? current?.id);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: project?.name ?? '',
      description: project?.description ?? '',
      color: project?.color ?? '#5b5bd6',
      status: project?.status ?? 'active',
      startDate: toDateInput(project?.startDate),
      dueDate: toDateInput(project?.dueDate),
      memberIds: [],
    },
  });

  const mutation = useMutation({
    mutationFn: async (v: Values) => {
      const body = {
        name: v.name,
        description: v.description,
        color: v.color,
        status: v.status as ProjectStatus,
        startDate: fromDateInput(v.startDate),
        dueDate: fromDateInput(v.dueDate),
      };
      return project ? projectApi.update(project.id, body) : projectApi.create(current!.id, { ...body, memberIds: v.memberIds });
    },
    onMutate: () => onBusy(true),
    onSettled: () => onBusy(false),
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ['projects'] });
      void qc.invalidateQueries({ queryKey: qk.project(p.id) });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(project ? 'Project updated' : `Project “${p.name}” created`);
      onClose();
      if (!project) navigate(`/projects/${p.id}`);
    },
    onError: (err) => {
      const e = parseError(err);
      Object.entries(e.fields).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      setServerError(e.message);
    },
  });

  const memberOptions = (members.data ?? [])
    .filter((m) => m.user.id !== user?.id)
    .map((m) => ({ value: m.user.id, label: m.user.name, hint: m.user.email, icon: <Avatar user={m.user} size="xs" /> }));

  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) => mutation.mutateAsync(v).catch(() => undefined))}
      aria-label={project ? 'Edit project' : 'Create project'}
    >
      <TextInput label="Project name" placeholder="e.g. Website redesign" autoFocus error={errors.name?.message} {...register('name')} />
      <TextArea
        label="Description"
        rows={3}
        placeholder="Goals, scope, links…"
        error={errors.description?.message}
        {...register('description')}
      />
      <div className="row g-3">
        <div className="col-12 col-md-4">
          <Field label="Status" htmlFor="project-status">
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select
                  id="project-status"
                  value={field.value}
                  onChange={(v) => field.onChange(v ?? 'active')}
                  options={PROJECT_STATUSES.map((s) => ({ value: s.value, label: s.label }))}
                />
              )}
            />
          </Field>
        </div>
        <div className="col-6 col-md-4">
          <TextInput type="date" label="Start date" error={errors.startDate?.message} {...register('startDate')} />
        </div>
        <div className="col-6 col-md-4">
          <TextInput type="date" label="Due date" error={errors.dueDate?.message} {...register('dueDate')} />
        </div>
      </div>
      {!project && (
        <Field label="Members" htmlFor="project-members" hint="You are added automatically. Only workspace members can be added.">
          <Controller
            control={control}
            name="memberIds"
            render={({ field }) => (
              <Select
                id="project-members"
                multiple
                searchable
                value={field.value}
                onChange={field.onChange}
                options={memberOptions}
                placeholder="Add teammates…"
                emptyText={members.isLoading ? 'Loading…' : 'No other members'}
              />
            )}
          />
        </Field>
      )}
      <Field label="Color">
        <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
      </Field>
      <div className="d-flex justify-content-end gap-2 mt-2">
        <Button onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={mutation.isPending}>
          {project ? 'Save changes' : 'Create project'}
        </Button>
      </div>
      <FormErrorSummary errors={[errors.name?.message, errors.description?.message, errors.dueDate?.message]} serverError={serverError} />
    </form>
  );
}
