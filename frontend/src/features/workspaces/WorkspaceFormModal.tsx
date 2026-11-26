import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Field, FormErrorSummary, TextArea, TextInput } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { ColorPicker } from '@/components/ui/Pickers';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { parseError } from '@/services/api';
import { workspaceApi } from '@/services/endpoints';
import type { Workspace } from '@/types';

const workspaceSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60, 'Name must be at most 60 characters'),
  description: z.string().trim().max(500, 'Description must be at most 500 characters'),
  color: z.string(),
});
export type WorkspaceValues = z.infer<typeof workspaceSchema>;

export function WorkspaceForm({
  initial,
  onSubmit,
  submitLabel,
  onCancel,
}: {
  initial?: Partial<WorkspaceValues>;
  onSubmit: (v: WorkspaceValues) => Promise<void>;
  submitLabel: string;
  onCancel?: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<WorkspaceValues>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: { name: '', description: '', color: '#5b5bd6', ...initial },
  });
  useEffect(() => reset({ name: '', description: '', color: '#5b5bd6', ...initial }), [initial, reset]);

  return (
    <form
      noValidate
      onSubmit={handleSubmit(async (v) => {
        setServerError(null);
        try {
          await onSubmit(v);
        } catch (err) {
          setServerError(parseError(err).message);
        }
      })}
    >
      <TextInput label="Workspace name" placeholder="e.g. Acme Product" error={errors.name?.message} autoFocus {...register('name')} />
      <TextArea
        label="Description"
        rows={3}
        placeholder="What does this workspace cover?"
        error={errors.description?.message}
        {...register('description')}
      />
      <Field label="Color">
        <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
      </Field>
      <div className="d-flex justify-content-end gap-2">
        {onCancel && (
          <Button onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
      <FormErrorSummary errors={[errors.name?.message, errors.description?.message]} serverError={serverError} />
    </form>
  );
}

export function WorkspaceFormModal({ open, onClose, workspace }: { open: boolean; onClose: () => void; workspace?: Workspace }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { setCurrentId } = useWorkspace();
  const mutation = useMutation({
    mutationFn: (v: WorkspaceValues) => (workspace ? workspaceApi.update(workspace.id, v) : workspaceApi.create(v)),
    onSuccess: (ws) => {
      void qc.invalidateQueries({ queryKey: qk.workspaces });
      toast.success(workspace ? 'Workspace updated' : `Workspace “${ws.name}” created`);
      onClose();
      if (!workspace) {
        setCurrentId(ws.id);
        navigate(`/w/${ws.id}`);
      }
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={workspace ? 'Edit workspace' : 'Create workspace'}
      description="Workspaces keep teams, projects and tasks separate."
      busy={mutation.isPending}
    >
      <WorkspaceForm
        initial={workspace ? { name: workspace.name, description: workspace.description, color: workspace.color } : undefined}
        onSubmit={async (v) => void (await mutation.mutateAsync(v))}
        submitLabel={workspace ? 'Save changes' : 'Create workspace'}
        onCancel={onClose}
      />
    </Modal>
  );
}
