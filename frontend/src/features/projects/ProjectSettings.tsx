import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Avatar, Card } from '@/components/ui/Display';
import { Select } from '@/components/ui/Dropdown';
import { ConfirmDialog } from '@/components/ui/Modal';
import { ImageUploadButton } from '@/components/ui/Pickers';
import { qk } from '@/hooks/queryKeys';
import { errorMessage } from '@/services/api';
import { projectApi } from '@/services/endpoints';
import type { Project, UserRef } from '@/types';
import { useWorkspaceMembers } from '@/hooks/useWorkspaceMembers';

export function ProjectSettings({ project }: { project: Project }) {
  const qc = useQueryClient();
  const members = useWorkspaceMembers(project.workspace);
  const [toAdd, setToAdd] = useState<string | null>(null);
  const [removing, setRemoving] = useState<UserRef | null>(null);
  const canManage = project.canManage;

  const set = (p: Project) => {
    qc.setQueryData(qk.project(project.id), p);
    void qc.invalidateQueries({ queryKey: ['projects'] });
  };
  const add = useMutation({
    mutationFn: (id: string) => projectApi.addMember(project.id, id),
    onSuccess: (p) => (set(p), setToAdd(null), toast.success('Member added')),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => projectApi.removeMember(project.id, id),
    onSuccess: (p) => {
      set(p);
      setRemoving(null);
      void qc.invalidateQueries({ queryKey: qk.board(project.id) });
      toast.success('Member removed');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const cover = useMutation({
    mutationFn: (f: File) => projectApi.uploadCover(project.id, f),
    onSuccess: set,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const removeCover = useMutation({ mutationFn: () => projectApi.removeCover(project.id), onSuccess: set });

  const candidates = (members.data ?? []).filter((m) => !project.members.some((pm) => pm.id === m.user.id));

  return (
    <div className="row g-3">
      <div className="col-12 col-xl-7">
        <Card title={`Members (${project.members.length})`} noBody>
          {canManage && !project.archived && (
            <div className="d-flex gap-2 p-3 border-bottom flex-wrap">
              <div className="flex-grow-1" style={{ minWidth: 200 }}>
                <Select
                  searchable
                  ariaLabel="Workspace member to add"
                  placeholder={candidates.length ? 'Add a workspace member…' : 'All workspace members are in this project'}
                  disabled={!candidates.length}
                  value={toAdd}
                  onChange={setToAdd}
                  options={candidates.map((m) => ({
                    value: m.user.id,
                    label: m.user.name,
                    hint: m.user.email,
                    icon: <Avatar user={m.user} size="xs" />,
                  }))}
                />
              </div>
              <Button
                variant="primary"
                icon={<UserPlus size={15} />}
                disabled={!toAdd}
                loading={add.isPending}
                onClick={() => toAdd && add.mutate(toAdd)}
              >
                Add
              </Button>
            </div>
          )}
          <ul className="list-unstyled mb-0">
            {project.members.map((m) => (
              <li key={m.id} className="d-flex align-items-center gap-3 px-4 py-3 border-bottom">
                <Avatar user={m} />
                <div className="flex-grow-1 min-w-0">
                  <div className="fw-medium truncate">
                    {m.name} {m.id === project.owner.id && <span className="badge-pl badge-pl--primary ms-1">Owner</span>}
                  </div>
                  <div className="fs-xs text-muted truncate">{m.jobTitle || m.email}</div>
                </div>
                {canManage && m.id !== project.owner.id && !project.archived && (
                  <Button size="sm" variant="danger-ghost" icon={<UserMinus size={14} />} onClick={() => setRemoving(m)}>
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <div className="col-12 col-xl-5">
        <Card title="Cover image">
          <div
            className="mb-3"
            style={{
              height: 120,
              borderRadius: 10,
              background: project.coverImage
                ? `center / cover url(${project.coverImage.url})`
                : `linear-gradient(135deg, ${project.color}, ${project.color}aa)`,
            }}
          />
          {canManage ? (
            <ImageUploadButton
              label="Upload cover"
              onFile={(f) => cover.mutate(f)}
              loading={cover.isPending || removeCover.isPending}
              hasImage={Boolean(project.coverImage)}
              onRemove={() => removeCover.mutate()}
            />
          ) : (
            <p className="text-muted fs-sm mb-0">Only managers can change the cover.</p>
          )}
        </Card>
      </div>
      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove member?"
        message={`${removing?.name} will lose access to this project. Their open tasks will become unassigned.`}
        confirmLabel="Remove"
        loading={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}
