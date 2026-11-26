import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, FolderKanban } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Spinner, WorkspaceLogo } from '@/components/ui/Display';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { errorMessage, parseError } from '@/services/api';
import { invitationApi } from '@/services/endpoints';
import { formatDate } from '@/utils/format';

/** Public landing page for /invite/:token — works signed in or out. */
export default function InvitePage() {
  const { token = '' } = useParams();
  const { status, user, logout } = useAuth();
  const { setCurrentId } = useWorkspace();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const preview = useQuery({ queryKey: ['invite', token], queryFn: () => invitationApi.preview(token), retry: false });
  const accept = useMutation({
    mutationFn: () => invitationApi.acceptToken(token),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: qk.workspaces });
      void qc.invalidateQueries({ queryKey: qk.myInvitations });
      setCurrentId(r.workspaceId);
      navigate(`/w/${r.workspaceId}`, { replace: true });
    },
  });

  const next = encodeURIComponent(`/invite/${token}`);
  const inv = preview.data;
  const unusable = inv && (inv.expired || inv.status !== 'pending');
  const wrongAccount = inv && user && user.email.toLowerCase() !== inv.email;

  return (
    <div className="d-grid min-vh-100 p-3" style={{ placeItems: 'center' }}>
      <div className="card-pl w-100" style={{ maxWidth: 460 }}>
        <div className="card-pl__body text-center p-5">
          <span className="brand justify-content-center mb-4">
            <span className="brand__mark">
              <FolderKanban size={16} />
            </span>
            ProjectTemplate
          </span>
          {preview.isLoading || status === 'loading' ? (
            <Spinner label="Loading invitation" />
          ) : preview.isError ? (
            <>
              <AlertTriangle className="text-danger mb-3" size={28} />
              <h1 className="h5">Invitation not found</h1>
              <p className="text-muted">
                {parseError(preview.error).status === 404
                  ? 'This link is invalid. Ask a workspace manager for a new invitation.'
                  : errorMessage(preview.error)}
              </p>
              <Link to="/" className="btn-pl btn-pl--secondary">
                Go to ProjectTemplate
              </Link>
            </>
          ) : inv ? (
            <>
              <div className="d-flex justify-content-center mb-3">
                <WorkspaceLogo ws={inv.workspace} size="lg" />
              </div>
              <h1 className="h5 mb-1">Join {inv.workspace.name}</h1>
              <p className="text-muted mb-4">
                {inv.invitedBy?.name ?? 'A manager'} invited <strong>{inv.email}</strong> as {inv.role}.
              </p>
              {unusable ? (
                <div className="form-summary text-start mb-3">
                  {inv.status === 'accepted'
                    ? 'This invitation has already been used.'
                    : inv.status === 'revoked'
                      ? 'This invitation was revoked.'
                      : `This invitation expired on ${formatDate(inv.expiresAt)}.`}{' '}
                  Ask a workspace manager for a new one.
                </div>
              ) : status === 'guest' ? (
                <div className="d-flex flex-column gap-2">
                  <Link to={`/login?next=${next}`} className="btn-pl btn-pl--primary btn-pl--lg btn-pl--block">
                    Sign in to accept
                  </Link>
                  <Link
                    to={`/register?next=${next}&email=${encodeURIComponent(inv.email)}`}
                    className="btn-pl btn-pl--secondary btn-pl--lg btn-pl--block"
                  >
                    Create an account
                  </Link>
                </div>
              ) : wrongAccount ? (
                <>
                  <div className="form-summary text-start mb-3">
                    You’re signed in as <strong>{user!.email}</strong>, but this invitation was sent to <strong>{inv.email}</strong>.
                  </div>
                  <Button block onClick={() => void logout()}>
                    Sign out and switch account
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="primary"
                    size="lg"
                    block
                    loading={accept.isPending}
                    onClick={() => accept.mutate()}
                    icon={<CheckCircle2 size={16} />}
                    data-testid="accept-invite"
                  >
                    Accept invitation
                  </Button>
                  {accept.isError && <div className="form-summary text-start">{errorMessage(accept.error)}</div>}
                </>
              )}
              <p className="fs-xs text-faint mt-4 mb-0">Expires {formatDate(inv.expiresAt)}</p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
