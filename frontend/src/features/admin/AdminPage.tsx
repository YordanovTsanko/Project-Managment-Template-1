import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Building2, CheckCircle2, FolderKanban, ListChecks, MoreHorizontal, Search, Settings, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Pagination,
  ProgressBar,
  Skeleton,
  SkeletonList,
  WorkspaceLogo,
} from '@/components/ui/Display';
import { Menu, MenuDivider, MenuItem, Select } from '@/components/ui/Dropdown';
import { Field, TextInput } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useDebounced } from '@/hooks/useMediaQuery';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage } from '@/services/api';
import { adminApi } from '@/services/endpoints';
import type { PlatformRole, User } from '@/types';
import { PLATFORM_ROLE_LABEL, PROJECT_STATUS } from '@/utils/constants';
import { cn, formatDate, timeAgo } from '@/utils/format';

const TABS = [
  { id: 'overview', label: 'Overview', icon: ShieldCheck },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'workspaces', label: 'Workspaces', icon: Building2 },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="toolbar__search input-group-pl">
      <Search size={15} className="input-group-pl__icon" aria-hidden />
      <input
        className="input-pl"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={placeholder}
      />
    </div>
  );
}

function Overview() {
  const { data, isLoading, isError, error } = useQuery({ queryKey: ['admin', 'stats'], queryFn: adminApi.stats });
  if (isError) return <ErrorState message={errorMessage(error)} />;
  if (isLoading || !data) return <Skeleton height={200} />;
  const cards = [
    {
      label: 'Users',
      value: data.users.total,
      meta: `${data.users.active} active · ${data.users.disabled} disabled`,
      icon: <Users size={16} />,
    },
    { label: 'New users (30d)', value: data.users.newLast30Days, icon: <Users size={16} /> },
    { label: 'Workspaces', value: data.workspaces, icon: <Building2 size={16} /> },
    { label: 'Projects', value: data.projects.active, meta: `${data.projects.archived} archived`, icon: <FolderKanban size={16} /> },
    { label: 'Tasks', value: data.tasks.total, meta: `${data.tasks.completed} completed`, icon: <ListChecks size={16} /> },
  ];
  return (
    <>
      <div className="row g-3 mb-4">
        {cards.map((c) => (
          <div key={c.label} className="col-6 col-lg">
            <div className="card-pl stat-card">
              <div className="stat-card__top">
                {c.label}
                <span className="stat-card__icon">{c.icon}</span>
              </div>
              <div className="stat-card__value">{c.value}</div>
              {c.meta && <div className="stat-card__meta">{c.meta}</div>}
            </div>
          </div>
        ))}
      </div>
      <Card title="Users by role">
        <div className="d-flex flex-column gap-3">
          {(['admin', 'project_manager', 'member'] as PlatformRole[]).map((r) => {
            const n = data.users.byRole[r] ?? 0;
            return (
              <div key={r}>
                <div className="d-flex fs-sm mb-1">
                  {PLATFORM_ROLE_LABEL[r]}
                  <span className="ms-auto tabular text-muted">{n}</span>
                </div>
                <ProgressBar value={data.users.total ? (n / data.users.total) * 100 : 0} />
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}

function UsersTab() {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [role, setRole] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [toggling, setToggling] = useState<User | null>(null);
  const search = useDebounced(q, 300);
  const params = { q: search || undefined, role: role ?? undefined, status: status ?? undefined, page, limit: 20 };
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['admin', 'users', params],
    queryFn: () => adminApi.users(params),
    placeholderData: keepPreviousData,
  });
  const update = useMutation({
    mutationFn: (v: { id: string; body: { role?: string; isActive?: boolean } }) => adminApi.updateUser(v.id, v.body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] });
      setToggling(null);
      toast.success('User updated');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <div className="toolbar">
        <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Search users…" />
        <div style={{ minWidth: 170 }}>
          <Select
            compact
            clearable
            ariaLabel="Filter by role"
            placeholder="All roles"
            value={role}
            onChange={(v) => (setRole(v), setPage(1))}
            options={(Object.keys(PLATFORM_ROLE_LABEL) as PlatformRole[]).map((r) => ({ value: r, label: PLATFORM_ROLE_LABEL[r] }))}
          />
        </div>
        <div style={{ minWidth: 150 }}>
          <Select
            compact
            clearable
            ariaLabel="Filter by status"
            placeholder="Any status"
            value={status}
            onChange={(v) => (setStatus(v), setPage(1))}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'disabled', label: 'Disabled' },
            ]}
          />
        </div>
      </div>
      {isError ? (
        <ErrorState message={errorMessage(error)} />
      ) : isLoading ? (
        <SkeletonList rows={6} />
      ) : !data!.items.length ? (
        <div className="card-pl">
          <EmptyState icon={<Users size={22} />} title="No users found" />
        </div>
      ) : (
        <div className="card-pl">
          <div className="table-scroll">
            <table className="table-pl" data-testid="admin-users">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Workspaces</th>
                  <th>Last login</th>
                  <th>Joined</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data!.items.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <Avatar user={u} size="sm" />
                        <div className="min-w-0">
                          <div className="fw-medium truncate">{u.name}</div>
                          <div className="fs-xs text-muted truncate">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge tone={u.role === 'admin' ? 'primary' : u.role === 'project_manager' ? 'info' : undefined}>
                        {PLATFORM_ROLE_LABEL[u.role]}
                      </Badge>
                    </td>
                    <td>
                      <Badge tone={u.isActive ? 'success' : 'danger'} dot>
                        {u.isActive ? 'Active' : 'Disabled'}
                      </Badge>
                    </td>
                    <td className="tabular">{u.workspaceCount}</td>
                    <td className="text-muted fs-sm text-nowrap">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</td>
                    <td className="text-muted fs-sm text-nowrap">{formatDate(u.createdAt)}</td>
                    <td className="text-end">
                      {u.id !== me?.id && (
                        <Menu
                          align="end"
                          label={`Manage ${u.name}`}
                          trigger={(p) => (
                            <Button
                              {...p}
                              size="sm"
                              variant="ghost"
                              iconOnly
                              icon={<MoreHorizontal size={16} />}
                              aria-label={`Manage ${u.name}`}
                            />
                          )}
                        >
                          {(close) => (
                            <>
                              <div className="dd__heading">Platform role</div>
                              {(Object.keys(PLATFORM_ROLE_LABEL) as PlatformRole[]).map((r) => (
                                <MenuItem
                                  key={r}
                                  disabled={u.role === r}
                                  onSelect={() => (close(), update.mutate({ id: u.id, body: { role: r } }))}
                                >
                                  {PLATFORM_ROLE_LABEL[r]} {u.role === r && '✓'}
                                </MenuItem>
                              ))}
                              <MenuDivider />
                              <MenuItem
                                danger={u.isActive}
                                icon={u.isActive ? <Ban size={15} /> : <CheckCircle2 size={15} />}
                                onSelect={() => (close(), setToggling(u))}
                              >
                                {u.isActive ? 'Disable account' : 'Activate account'}
                              </MenuItem>
                            </>
                          )}
                        </Menu>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...data!.meta} onPage={setPage} />
        </div>
      )}
      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling?.isActive ? 'Disable account?' : 'Activate account?'}
        message={
          toggling?.isActive
            ? `${toggling.name} will be signed out everywhere and won’t be able to sign in.`
            : `${toggling?.name} will be able to sign in again.`
        }
        confirmLabel={toggling?.isActive ? 'Disable' : 'Activate'}
        danger={toggling?.isActive}
        loading={update.isPending}
        onClose={() => setToggling(null)}
        onConfirm={() => toggling && update.mutate({ id: toggling.id, body: { isActive: !toggling.isActive } })}
      />
    </>
  );
}

function WorkspacesTab() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q, 300);
  const params = { q: search || undefined, page, limit: 20 };
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'workspaces', params],
    queryFn: () => adminApi.workspaces(params),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <div className="toolbar">
        <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Search workspaces…" />
      </div>
      {isLoading ? (
        <SkeletonList />
      ) : !data!.items.length ? (
        <div className="card-pl">
          <EmptyState title="No workspaces" />
        </div>
      ) : (
        <div className="card-pl">
          <div className="table-scroll">
            <table className="table-pl">
              <thead>
                <tr>
                  <th>Workspace</th>
                  <th>Owner</th>
                  <th>Members</th>
                  <th>Projects</th>
                  <th>Tasks</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {data!.items.map((w) => (
                  <tr key={w.id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <WorkspaceLogo ws={w} />
                        <span className="fw-medium">{w.name}</span>
                      </div>
                    </td>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <Avatar user={w.owner} size="xs" />
                        {w.owner?.name}
                      </div>
                    </td>
                    <td className="tabular">{w.memberCount}</td>
                    <td className="tabular">{w.projectCount}</td>
                    <td className="tabular">{w.taskCount}</td>
                    <td className="text-muted fs-sm">{formatDate(w.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...data!.meta} onPage={setPage} />
        </div>
      )}
    </>
  );
}

function ProjectsTab() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q, 300);
  const params = { q: search || undefined, page, limit: 20 };
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'projects', params],
    queryFn: () => adminApi.projects(params),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <div className="toolbar">
        <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Search projects…" />
      </div>
      {isLoading ? (
        <SkeletonList />
      ) : !data!.items.length ? (
        <div className="card-pl">
          <EmptyState title="No projects" />
        </div>
      ) : (
        <div className="card-pl">
          <div className="table-scroll">
            <table className="table-pl">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Workspace</th>
                  <th>Status</th>
                  <th>Members</th>
                  <th style={{ minWidth: 140 }}>Progress</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {data!.items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="d-inline-flex align-items-center gap-2">
                        <span className="nav-item__dot" style={{ background: p.color }} />
                        <span className="fw-medium">{p.name}</span>
                        {p.archived && <Badge>Archived</Badge>}
                      </span>
                    </td>
                    <td className="text-nowrap">{p.workspace?.name}</td>
                    <td>
                      <span className={cn('badge-pl', `badge-pl--${PROJECT_STATUS[p.status].tone}`)}>{PROJECT_STATUS[p.status].label}</span>
                    </td>
                    <td className="tabular">{p.memberCount}</td>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <div className="flex-grow-1">
                          <ProgressBar value={p.taskStats.progress} color={p.color} />
                        </div>
                        <span className="fs-xs tabular text-muted">
                          {p.taskStats.done}/{p.taskStats.total}
                        </span>
                      </div>
                    </td>
                    <td className="text-muted fs-sm">{formatDate(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...data!.meta} onPage={setPage} />
        </div>
      )}
    </>
  );
}

function AnnouncementForm({ initial, saving, onSave }: { initial: string; saving: boolean; onSave: (v: string) => void }) {
  const [announcement, setAnnouncement] = useState(initial);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(announcement);
      }}
    >
      <TextInput
        label="Announcement banner"
        placeholder="Shown to every signed-in user (leave empty to hide)"
        value={announcement}
        maxLength={280}
        onChange={(e) => setAnnouncement(e.target.value)}
        hint={`${announcement.length}/280`}
      />
      <div className="d-flex justify-content-end">
        <Button type="submit" variant="primary" loading={saving} disabled={announcement === initial}>
          Save announcement
        </Button>
      </div>
    </form>
  );
}

function SettingsTab() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'settings'], queryFn: adminApi.settings });
  const save = useMutation({
    mutationFn: adminApi.updateSettings,
    onSuccess: (s) => {
      qc.setQueryData(['admin', 'settings'], s);
      void qc.invalidateQueries({ queryKey: ['config'] });
      toast.success('Settings saved');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (isLoading || !data) return <Skeleton height={200} />;
  return (
    <Card title="Platform settings">
      <div className="d-flex align-items-center justify-content-between gap-3 mb-4">
        <div>
          <div className="fw-medium">Allow new registrations</div>
          <div className="fs-sm text-muted">When off, only existing accounts can sign in.</div>
        </div>
        <label className="checkbox-pl">
          <input
            type="checkbox"
            checked={data.allowRegistration}
            onChange={(e) => save.mutate({ allowRegistration: e.target.checked })}
            aria-label="Allow new registrations"
          />
          {data.allowRegistration ? 'On' : 'Off'}
        </label>
      </div>
      <Field label="Default role for new accounts" htmlFor="default-role" hint="Project managers can create their own workspaces.">
        <div style={{ maxWidth: 260 }}>
          <Select
            id="default-role"
            value={data.defaultUserRole}
            onChange={(v) => v && save.mutate({ defaultUserRole: v })}
            options={[
              { value: 'member', label: 'Member' },
              { value: 'project_manager', label: 'Project Manager' },
            ]}
          />
        </div>
      </Field>
      <AnnouncementForm
        key={data.announcement}
        initial={data.announcement}
        saving={save.isPending}
        onSave={(announcement) => save.mutate({ announcement })}
      />
    </Card>
  );
}

export default function AdminPage() {
  useBreadcrumbs([{ label: 'Admin console' }]);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'overview';
  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Admin console</h1>
          <p className="page__subtitle">Platform-wide users, workspaces and settings.</p>
        </div>
      </div>
      <div className="tabs-pl mb-4" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className="tabs-pl__tab"
            onClick={() => setParams({ tab: t.id }, { replace: true })}
          >
            <t.icon size={15} /> {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'overview' && <Overview />}
        {tab === 'users' && <UsersTab />}
        {tab === 'workspaces' && <WorkspacesTab />}
        {tab === 'projects' && <ProjectsTab />}
        {tab === 'settings' && <SettingsTab />}
      </div>
    </div>
  );
}
