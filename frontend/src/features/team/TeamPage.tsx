import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, MoreHorizontal, Search, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Avatar, Badge, Card, EmptyState, ErrorState, Pagination, SkeletonList } from '@/components/ui/Display';
import { Menu, MenuDivider, MenuItem, Select } from '@/components/ui/Dropdown';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useDebounced } from '@/hooks/useMediaQuery';
import { qk } from '@/hooks/queryKeys';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage } from '@/services/api';
import { workspaceApi } from '@/services/endpoints';
import type { WorkspaceMember, WorkspaceRole } from '@/types';
import { WORKSPACE_ROLE_LABEL } from '@/utils/constants';
import { formatDate, timeAgo } from '@/utils/format';
import { InviteModal } from './InviteModal';

export default function TeamPage() {
  const { current, canManage } = useWorkspace();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [role, setRole] = useState<WorkspaceRole | null>(null);
  const [page, setPage] = useState(1);
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<WorkspaceMember | null>(null);
  const search = useDebounced(q, 300);
  const wsId = current!.id;
  useBreadcrumbs([{ label: current?.name ?? 'Workspace', to: `/w/${wsId}` }, { label: 'Team' }]);

  const params = { q: search || undefined, role: role ?? undefined, page, limit: 20 };
  const members = useQuery({
    queryKey: qk.members(wsId, params),
    queryFn: () => workspaceApi.members(wsId, params),
    placeholderData: keepPreviousData,
  });
  const invitations = useQuery({ queryKey: qk.invitations(wsId), queryFn: () => workspaceApi.invitations(wsId), enabled: canManage });

  const refresh = () => qc.invalidateQueries({ queryKey: ['members', wsId] });
  const changeRole = useMutation({
    mutationFn: (v: { userId: string; role: 'manager' | 'member' }) => workspaceApi.updateMemberRole(wsId, v.userId, v.role),
    onSuccess: () => (refresh(), toast.success('Role updated')),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (userId: string) => workspaceApi.removeMember(wsId, userId),
    onSuccess: () => {
      void refresh();
      void qc.invalidateQueries({ queryKey: qk.workspaces });
      setRemoving(null);
      toast.success('Member removed');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => workspaceApi.revokeInvitation(wsId, id),
    onSuccess: () => (qc.invalidateQueries({ queryKey: qk.invitations(wsId) }), toast.success('Invitation revoked')),
  });

  const isOwner = current?.myRole === 'owner';

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Team</h1>
          <p className="page__subtitle">
            {current?.memberCount} members in {current?.name}
          </p>
        </div>
        {canManage && (
          <Button variant="primary" icon={<UserPlus size={16} />} onClick={() => setInviting(true)} data-testid="invite-button">
            Invite member
          </Button>
        )}
      </div>

      <div className="toolbar">
        <div className="toolbar__search input-group-pl">
          <Search size={15} className="input-group-pl__icon" aria-hidden />
          <input
            className="input-pl"
            placeholder="Search by name, email or title…"
            value={q}
            onChange={(e) => (setQ(e.target.value), setPage(1))}
            aria-label="Search members"
          />
        </div>
        <div style={{ minWidth: 150 }}>
          <Select
            compact
            ariaLabel="Filter by role"
            clearable
            placeholder="All roles"
            value={role}
            onChange={(v) => (setRole(v), setPage(1))}
            options={(['owner', 'manager', 'member'] as const).map((r) => ({ value: r, label: WORKSPACE_ROLE_LABEL[r] }))}
          />
        </div>
        {(q || role) && (
          <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => (setQ(''), setRole(null), setPage(1))}>
            Reset
          </Button>
        )}
      </div>

      <div className="row g-3">
        <div className={canManage ? 'col-12 col-xl-8' : 'col-12'}>
          {members.isError ? (
            <ErrorState message={errorMessage(members.error)} onRetry={() => void members.refetch()} />
          ) : members.isLoading ? (
            <SkeletonList rows={6} height={56} />
          ) : !members.data!.items.length ? (
            <div className="card-pl">
              <EmptyState icon={<Users size={22} />} title="No members found" description="Try a different search." />
            </div>
          ) : (
            <div className="card-pl">
              <div className="table-scroll">
                <table className="table-pl" data-testid="members-table">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Role</th>
                      <th>Open tasks</th>
                      <th>Completed</th>
                      <th>Joined</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {members.data!.items.map((m) => {
                      const self = m.user.id === user?.id;
                      const canEdit = canManage && !self && m.role !== 'owner';
                      const canRemove = canEdit && (m.role !== 'manager' || isOwner);
                      return (
                        <tr key={m.user.id}>
                          <td>
                            <Link
                              to={`/w/${wsId}/team/${m.user.id}`}
                              className="d-flex align-items-center gap-2 text-reset text-decoration-none"
                            >
                              <Avatar user={m.user} />
                              <span className="min-w-0">
                                <span className="d-block fw-medium truncate">
                                  {m.user.name} {self && <span className="text-faint fw-normal">(you)</span>}
                                </span>
                                <span className="d-block fs-xs text-muted truncate">{m.user.jobTitle || m.user.email}</span>
                              </span>
                            </Link>
                          </td>
                          <td>
                            <Badge tone={m.role === 'owner' ? 'primary' : m.role === 'manager' ? 'info' : undefined}>
                              {WORKSPACE_ROLE_LABEL[m.role]}
                            </Badge>
                          </td>
                          <td className="tabular">{m.openTasks}</td>
                          <td className="tabular">{m.completedTasks}</td>
                          <td className="text-muted fs-sm text-nowrap">{formatDate(m.joinedAt)}</td>
                          <td className="text-end">
                            {canEdit && (
                              <Menu
                                align="end"
                                label={`Actions for ${m.user.name}`}
                                trigger={(p) => (
                                  <Button
                                    {...p}
                                    size="sm"
                                    variant="ghost"
                                    iconOnly
                                    icon={<MoreHorizontal size={16} />}
                                    aria-label={`Actions for ${m.user.name}`}
                                  />
                                )}
                              >
                                {(close) => (
                                  <>
                                    <div className="dd__heading">Change role</div>
                                    {(['manager', 'member'] as const).map((r) => (
                                      <MenuItem
                                        key={r}
                                        disabled={m.role === r}
                                        onSelect={() => (close(), changeRole.mutate({ userId: m.user.id, role: r }))}
                                      >
                                        {WORKSPACE_ROLE_LABEL[r]} {m.role === r && '✓'}
                                      </MenuItem>
                                    ))}
                                    {canRemove && (
                                      <>
                                        <MenuDivider />
                                        <MenuItem danger icon={<UserMinus size={15} />} onSelect={() => (close(), setRemoving(m))}>
                                          Remove from workspace
                                        </MenuItem>
                                      </>
                                    )}
                                  </>
                                )}
                              </Menu>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination {...members.data!.meta} onPage={setPage} />
            </div>
          )}
        </div>
        {canManage && (
          <div className="col-12 col-xl-4">
            <Card title="Pending invitations" noBody>
              {invitations.isLoading ? (
                <div className="p-3">
                  <SkeletonList rows={2} />
                </div>
              ) : invitations.data?.length ? (
                <ul className="list-unstyled mb-0" data-testid="pending-invitations">
                  {invitations.data.map((i) => (
                    <li key={i.id} className="d-flex align-items-center gap-2 px-4 py-3 border-bottom">
                      <div className="flex-grow-1 min-w-0">
                        <div className="fw-medium truncate">{i.email}</div>
                        <div className="fs-xs text-muted d-flex align-items-center gap-1">
                          <Clock size={11} />{' '}
                          {i.expired ? <span className="text-danger">Expired</span> : `Expires ${formatDate(i.expiresAt)}`} · {i.role} ·
                          sent {timeAgo(i.createdAt)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => revoke.mutate(i.id)}
                        loading={revoke.isPending && revoke.variables === i.id}
                      >
                        Revoke
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState compact title="No pending invitations" description="Invite teammates by email to collaborate." />
              )}
            </Card>
          </div>
        )}
      </div>

      <InviteModal open={inviting} onClose={() => setInviting(false)} workspaceId={wsId} />
      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove member?"
        message={`${removing?.user.name} will lose access to ${current?.name} and all of its projects. Their open tasks will become unassigned.`}
        confirmLabel="Remove member"
        loading={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.user.id)}
      />
    </div>
  );
}
