import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState, ErrorState, SkeletonList, WorkspaceLogo } from '@/components/ui/Display';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage } from '@/services/api';
import { invitationApi } from '@/services/endpoints';
import { formatDate, timeAgo } from '@/utils/format';

export default function InvitationsPage() {
  useBreadcrumbs([{ label: 'Invitations' }]);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { setCurrentId } = useWorkspace();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: qk.myInvitations, queryFn: invitationApi.mine });
  const accept = useMutation({
    mutationFn: invitationApi.accept,
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: qk.workspaces });
      void qc.invalidateQueries({ queryKey: qk.myInvitations });
      toast.success('You joined the workspace');
      setCurrentId(r.workspaceId);
      navigate(`/w/${r.workspaceId}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const decline = useMutation({
    mutationFn: invitationApi.decline,
    onSuccess: () => (qc.invalidateQueries({ queryKey: qk.myInvitations }), toast.success('Invitation declined')),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <div className="page__header">
        <div>
          <h1 className="page__title">Invitations</h1>
          <p className="page__subtitle">Workspace invitations sent to your email address.</p>
        </div>
      </div>
      {isError ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <SkeletonList rows={3} height={64} />
      ) : !data?.length ? (
        <Card>
          <EmptyState
            icon={<Inbox size={22} />}
            title="No pending invitations"
            description="When someone invites you to a workspace, it will appear here."
          />
        </Card>
      ) : (
        <Card noBody>
          {data.map((i) => {
            const ws = typeof i.workspace === 'string' ? null : i.workspace;
            return (
              <div key={i.id} className="d-flex flex-wrap align-items-center gap-3 px-4 py-3 border-bottom">
                {ws && <WorkspaceLogo ws={ws} />}
                <div className="flex-grow-1 min-w-0">
                  <div className="fw-medium">{ws?.name}</div>
                  <div className="fs-xs text-muted">
                    {i.invitedBy.name} invited you as {i.role} · {timeAgo(i.createdAt)} · expires {formatDate(i.expiresAt)}
                  </div>
                </div>
                <div className="d-flex gap-2">
                  <Button size="sm" onClick={() => decline.mutate(i.id)} loading={decline.isPending && decline.variables === i.id}>
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => accept.mutate(i.id)}
                    loading={accept.isPending && accept.variables === i.id}
                  >
                    Accept
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
