import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Inbox, Sparkles } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState, SkeletonList, WorkspaceLogo } from '@/components/ui/Display';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage } from '@/services/api';
import { invitationApi, workspaceApi } from '@/services/endpoints';
import { WorkspaceForm } from './WorkspaceFormModal';

export default function OnboardingPage() {
  useBreadcrumbs([{ label: 'Get started' }]);
  const { user } = useAuth();
  const { workspaces, canCreateWorkspace, setCurrentId, isLoading } = useWorkspace();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const invites = useQuery({ queryKey: qk.myInvitations, queryFn: invitationApi.mine });
  const accept = useMutation({
    mutationFn: invitationApi.accept,
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: qk.workspaces });
      void qc.invalidateQueries({ queryKey: qk.myInvitations });
      setCurrentId(r.workspaceId);
      navigate(`/w/${r.workspaceId}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!isLoading && workspaces.length > 0) return <Navigate to="/" replace />;

  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <div className="page__header">
        <div>
          <h1 className="page__title">Welcome, {user?.name.split(' ')[0]} 👋</h1>
          <p className="page__subtitle">You’re not part of a workspace yet.</p>
        </div>
      </div>
      {invites.isLoading ? (
        <SkeletonList rows={2} />
      ) : invites.data?.length ? (
        <Card title="Pending invitations" className="mb-4" noBody>
          {invites.data.map((i) => {
            const ws = typeof i.workspace === 'string' ? null : i.workspace;
            return (
              <div key={i.id} className="d-flex align-items-center gap-3 p-3 border-bottom">
                {ws && <WorkspaceLogo ws={ws} />}
                <div className="flex-grow-1 min-w-0">
                  <div className="fw-medium truncate">{ws?.name}</div>
                  <div className="fs-xs text-muted">
                    Invited by {i.invitedBy.name} as {i.role}
                  </div>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  loading={accept.isPending && accept.variables === i.id}
                  onClick={() => accept.mutate(i.id)}
                >
                  Join
                </Button>
              </div>
            );
          })}
        </Card>
      ) : null}

      {canCreateWorkspace ? (
        <Card
          title={
            <h2 className="d-flex align-items-center gap-2">
              <Sparkles size={16} /> Create your first workspace
            </h2>
          }
        >
          <WorkspaceForm
            submitLabel="Create workspace"
            onSubmit={async (v) => {
              const ws = await workspaceApi.create(v);
              await qc.invalidateQueries({ queryKey: qk.workspaces });
              setCurrentId(ws.id);
              navigate(`/w/${ws.id}`);
            }}
          />
        </Card>
      ) : (
        !invites.data?.length && (
          <Card>
            <EmptyState
              icon={<Inbox size={22} />}
              title="Waiting for an invitation"
              description="Ask a project manager to invite you to their workspace. Invitations sent to your email will appear here and in your notifications."
            />
          </Card>
        )
      )}
    </div>
  );
}
