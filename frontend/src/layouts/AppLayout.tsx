import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Check,
  ChevronsUpDown,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu as MenuIcon,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Shield,
  Sun,
  User as UserIcon,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Avatar, Spinner, WorkspaceLogo } from '@/components/ui/Display';
import { Menu, MenuDivider, MenuItem } from '@/components/ui/Dropdown';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useGlobalRealtime, useSocketStatus } from '@/hooks/useRealtime';
import { configApi, invitationApi, projectApi } from '@/services/endpoints';
import { PLATFORM_ROLE_LABEL, WORKSPACE_ROLE_LABEL } from '@/utils/constants';
import { cn } from '@/utils/format';
import { WorkspaceFormModal } from '@/features/workspaces/WorkspaceFormModal';
import { BreadcrumbProvider, Breadcrumbs } from './Breadcrumbs';
import { NotificationsMenu } from './NotificationsMenu';

const COLLAPSE_KEY = 'projecttemplate.sidebar.collapsed';

function WorkspaceSwitcher({ onCreate }: { onCreate: () => void }) {
  const { workspaces, current, setCurrentId, canCreateWorkspace } = useWorkspace();
  const navigate = useNavigate();
  if (!current) return null;
  return (
    <Menu
      className="ws-switcher"
      label="Switch workspace"
      trigger={(p) => (
        <button {...p} className="ws-switcher__btn" data-testid="workspace-switcher" data-tooltip-pos="right">
          <WorkspaceLogo ws={current} />
          <span className="ws-switcher__meta">
            <strong>{current.name}</strong>
            <span>{WORKSPACE_ROLE_LABEL[current.myRole]}</span>
          </span>
          <ChevronsUpDown size={14} className="ws-switcher__chevron text-muted" aria-hidden />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="dd__heading">Workspaces</div>
          {workspaces.map((w) => (
            <MenuItem
              key={w.id}
              icon={<WorkspaceLogo ws={w} />}
              onSelect={() => {
                setCurrentId(w.id);
                close();
                navigate(`/w/${w.id}`);
              }}
            >
              <span className="d-flex align-items-center gap-2">
                {w.name}
                {w.id === current.id && <Check size={14} className="text-primary" />}
              </span>
            </MenuItem>
          ))}
          <MenuDivider />
          {canCreateWorkspace && (
            <MenuItem
              icon={<Plus size={15} />}
              onSelect={() => {
                close();
                onCreate();
              }}
            >
              Create workspace
            </MenuItem>
          )}
          <MenuItem
            icon={<Settings size={15} />}
            onSelect={() => {
              close();
              navigate(`/w/${current.id}/settings`);
            }}
          >
            Workspace settings
          </MenuItem>
        </>
      )}
    </Menu>
  );
}

function SidebarProjects({ onNavigate }: { onNavigate: () => void }) {
  const { currentId } = useWorkspace();
  const { data } = useQuery({
    queryKey: qk.projects(currentId!, { sidebar: true }),
    queryFn: () => projectApi.list(currentId!, { sort: 'updated', limit: 8 }),
    enabled: Boolean(currentId),
  });
  if (!data?.items.length) return null;
  return (
    <div className="sidebar__section">
      <div className="sidebar__label">Recent projects</div>
      {data.items.map((p) => (
        <NavLink
          key={p.id}
          to={`/projects/${p.id}`}
          className="nav-item"
          onClick={onNavigate}
          data-tooltip={p.name}
          data-tooltip-pos="right"
        >
          <span className="nav-item__dot" style={{ background: p.color }} aria-hidden />
          <span className="nav-item__text">{p.name}</span>
          <span className="nav-item__count tabular">{p.progress}%</span>
        </NavLink>
      ))}
    </div>
  );
}

function ConnectionIndicator() {
  const connected = useSocketStatus();
  return (
    <span
      className={cn('d-none d-sm-inline-flex align-items-center gap-1 fs-xs px-2', connected ? 'text-muted' : 'text-danger')}
      data-tooltip={connected ? 'Live updates connected' : 'Live updates disconnected — reconnecting…'}
      data-tooltip-pos="bottom"
      role="status"
      aria-label={connected ? 'Live updates connected' : 'Live updates disconnected'}
      data-testid="socket-status"
      data-connected={connected}
    >
      {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
    </span>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { current, currentId } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useMediaQuery('(min-width: 992px)');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  useGlobalRealtime();

  const { data: config } = useQuery({ queryKey: qk.config, queryFn: configApi.get, staleTime: 5 * 60_000 });
  const { data: invites } = useQuery({ queryKey: qk.myInvitations, queryFn: invitationApi.mine });

  // Close the mobile drawer on navigation (state adjusted during render, not in an effect).
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setMobileOpen(false);
  }
  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  const isCollapsed = isDesktop && collapsed;
  const closeMobile = () => setMobileOpen(false);
  const wsBase = currentId ? `/w/${currentId}` : '/';
  const navTip = (label: string) => (isCollapsed ? { 'data-tooltip': label, 'data-tooltip-pos': 'right' as const } : {});

  return (
    <BreadcrumbProvider>
      <a href="#main" className="visually-hidden-focusable">
        Skip to content
      </a>
      <div className="app-shell">
        <aside className={cn('sidebar', isCollapsed && 'is-collapsed', mobileOpen && 'is-open')} aria-label="Main navigation">
          <div className="sidebar__header">
            {!isCollapsed && (
              <NavLink to={wsBase} className="brand flex-grow-1">
                <span className="brand__mark">
                  <FolderKanban size={16} />
                </span>
                ProjectTemplate
              </NavLink>
            )}
            {isDesktop ? (
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                icon={isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
                aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                tooltip={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                tooltipPos="right"
                onClick={() => setCollapsed((c) => !c)}
                className={isCollapsed ? 'mx-auto' : ''}
              />
            ) : (
              <Button variant="ghost" size="sm" iconOnly icon={<X size={16} />} aria-label="Close navigation" onClick={closeMobile} />
            )}
          </div>
          <div className="sidebar__body">
            <div className="sidebar__section">
              <WorkspaceSwitcher onCreate={() => setCreating(true)} />
            </div>
            {current && (
              <div className="sidebar__section">
                <NavLink end to={wsBase} className="nav-item" onClick={closeMobile} {...navTip('Dashboard')}>
                  <LayoutDashboard size={17} />
                  <span className="nav-item__text">Dashboard</span>
                </NavLink>
                <NavLink to={`${wsBase}/my-tasks`} className="nav-item" onClick={closeMobile} {...navTip('My tasks')}>
                  <ListChecks size={17} />
                  <span className="nav-item__text">My tasks</span>
                </NavLink>
                <NavLink to={`${wsBase}/projects`} className="nav-item" onClick={closeMobile} {...navTip('Projects')}>
                  <FolderKanban size={17} />
                  <span className="nav-item__text">Projects</span>
                </NavLink>
                <NavLink to={`${wsBase}/team`} className="nav-item" onClick={closeMobile} {...navTip('Team')}>
                  <Users size={17} />
                  <span className="nav-item__text">Team</span>
                </NavLink>
              </div>
            )}
            <div className="sidebar__section">
              <NavLink to="/invitations" className="nav-item" onClick={closeMobile} {...navTip('Invitations')}>
                <Inbox size={17} />
                <span className="nav-item__text">Invitations</span>
                {Boolean(invites?.length) && <span className="badge-pl badge-pl--primary">{invites!.length}</span>}
              </NavLink>
              <NavLink to="/notifications" className="nav-item" onClick={closeMobile} {...navTip('Notifications')}>
                <Bell size={17} />
                <span className="nav-item__text">Notifications</span>
              </NavLink>
              {user?.role === 'admin' && (
                <NavLink to="/admin" className="nav-item" onClick={closeMobile} {...navTip('Admin console')}>
                  <Shield size={17} />
                  <span className="nav-item__text">Admin console</span>
                </NavLink>
              )}
            </div>
            {current && !isCollapsed && <SidebarProjects onNavigate={closeMobile} />}
          </div>
        </aside>
        {mobileOpen && !isDesktop && <div className="sidebar-backdrop" onClick={closeMobile} aria-hidden />}

        <div className={cn('app-main', isCollapsed && 'is-collapsed')}>
          {config?.announcement && <div className="announcement">{config.announcement}</div>}
          <header className="topbar">
            {!isDesktop && (
              <Button
                variant="ghost"
                iconOnly
                icon={<MenuIcon size={18} />}
                aria-label="Open navigation"
                onClick={() => setMobileOpen(true)}
                data-testid="mobile-menu"
              />
            )}
            <div className="topbar__breadcrumbs">
              <Breadcrumbs />
            </div>
            <div className="topbar__actions">
              <ConnectionIndicator />
              <Button
                variant="ghost"
                iconOnly
                icon={theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                tooltip={theme === 'dark' ? 'Light theme' : 'Dark theme'}
                tooltipPos="bottom"
                onClick={toggle}
              />
              <NotificationsMenu />
              <Menu
                align="end"
                label="Account"
                trigger={(p) => (
                  <button {...p} className="btn-pl btn-pl--ghost px-1" aria-label="Account menu" data-testid="user-menu">
                    <Avatar user={user} size="sm" />
                  </button>
                )}
              >
                {(close) => (
                  <>
                    <div className="px-2 py-2">
                      <div className="fw-medium truncate">{user?.name}</div>
                      <div className="fs-xs text-muted truncate">{user?.email}</div>
                      <span className="badge-pl mt-2">{user ? PLATFORM_ROLE_LABEL[user.role] : ''}</span>
                    </div>
                    <MenuDivider />
                    <MenuItem
                      icon={<UserIcon size={15} />}
                      onSelect={() => {
                        close();
                        navigate('/profile');
                      }}
                    >
                      Profile & security
                    </MenuItem>
                    <MenuItem icon={theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />} onSelect={toggle}>
                      {theme === 'dark' ? 'Light theme' : 'Dark theme'}
                    </MenuItem>
                    <MenuDivider />
                    <MenuItem
                      icon={<LogOut size={15} />}
                      onSelect={async () => {
                        close();
                        await logout();
                        navigate('/login');
                      }}
                    >
                      Sign out
                    </MenuItem>
                  </>
                )}
              </Menu>
            </div>
          </header>
          <main id="main" className="d-flex flex-column flex-grow-1" tabIndex={-1}>
            <Suspense fallback={<Spinner />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
      <WorkspaceFormModal open={creating} onClose={() => setCreating(false)} />
    </BreadcrumbProvider>
  );
}
