import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card, WorkspaceLogo } from '@/components/ui/Display';
import { TextInput } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Modal';
import { ImageUploadButton } from '@/components/ui/Pickers';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage } from '@/services/api';
import { workspaceApi } from '@/services/endpoints';
import { WorkspaceForm } from './WorkspaceFormModal';

export default function WorkspaceSettingsPage() {
  const { current, canManage } = useWorkspace();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState<'delete' | 'leave' | null>(null);
  const [typed, setTyped] = useState('');
  useBreadcrumbs([{ label: current?.name ?? 'Workspace', to: `/w/${current?.id}` }, { label: 'Settings' }]);

  const refresh = () => qc.invalidateQueries({ queryKey: qk.workspaces });
  const logo = useMutation({
    mutationFn: (f: File) => workspaceApi.uploadLogo(current!.id, f),
    onSuccess: () => (refresh(), toast.success('Logo updated')),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const removeLogo = useMutation({ mutationFn: () => workspaceApi.removeLogo(current!.id), onSuccess: () => refresh() });
  const remove = useMutation({
    mutationFn: () => workspaceApi.remove(current!.id),
    onSuccess: async () => {
      toast.success('Workspace deleted');
      await refresh();
      navigate('/');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const leave = useMutation({
    mutationFn: () => workspaceApi.removeMember(current!.id, user!.id),
    onSuccess: async () => {
      toast.success(`You left ${current!.name}`);
      await refresh();
      navigate('/');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!current) return null;
  const isOwner = current.myRole === 'owner';

  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <div className="page__header">
        <div>
          <h1 className="page__title">Workspace settings</h1>
          <p className="page__subtitle">Manage how {current.name} looks and who owns it.</p>
        </div>
      </div>

      <Card title="General" className="mb-4">
        {canManage ? (
          <WorkspaceForm
            initial={{ name: current.name, description: current.description, color: current.color }}
            submitLabel="Save changes"
            onSubmit={async (v) => {
              await workspaceApi.update(current.id, v);
              await refresh();
              toast.success('Workspace updated');
            }}
          />
        ) : (
          <p className="text-muted mb-0">Only owners and managers can change workspace settings.</p>
        )}
      </Card>

      {canManage && (
        <Card title="Logo" className="mb-4">
          <div className="d-flex flex-wrap align-items-center gap-4">
            <WorkspaceLogo ws={current} size="lg" />
            <ImageUploadButton
              label="Upload logo"
              onFile={(f) => logo.mutate(f)}
              loading={logo.isPending || removeLogo.isPending}
              hasImage={Boolean(current.logo)}
              onRemove={() => removeLogo.mutate()}
            />
          </div>
        </Card>
      )}

      <Card title="Danger zone">
        {isOwner ? (
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div>
              <div className="fw-medium">Delete workspace</div>
              <div className="fs-sm text-muted">Permanently deletes all projects, tasks, comments and activity in this workspace.</div>
            </div>
            <Button variant="danger" icon={<Trash2 size={15} />} onClick={() => setConfirm('delete')}>
              Delete workspace
            </Button>
          </div>
        ) : (
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div>
              <div className="fw-medium">Leave workspace</div>
              <div className="fs-sm text-muted">You will lose access to all projects in this workspace.</div>
            </div>
            <Button variant="danger-ghost" icon={<LogOut size={15} />} onClick={() => setConfirm('leave')}>
              Leave workspace
            </Button>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirm === 'delete'}
        title="Delete workspace?"
        confirmLabel="Delete permanently"
        loading={remove.isPending}
        onClose={() => (setConfirm(null), setTyped(''))}
        onConfirm={() => (typed === current.name ? remove.mutate() : toast.error('Type the workspace name to confirm'))}
        message={
          <>
            <p>
              This permanently deletes <strong>{current.name}</strong> and everything in it. This cannot be undone.
            </p>
            <TextInput
              label={`Type “${current.name}” to confirm`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              wrapperClassName="mb-0"
            />
          </>
        }
      />
      <ConfirmDialog
        open={confirm === 'leave'}
        title="Leave workspace?"
        confirmLabel="Leave"
        loading={leave.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => leave.mutate()}
        message={`You will need a new invitation to rejoin ${current.name}.`}
      />
    </div>
  );
}
