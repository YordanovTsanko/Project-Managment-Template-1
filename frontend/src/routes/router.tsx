import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router';
import { Spinner } from '@/components/ui/Display';
import { useWorkspace } from '@/context/WorkspaceContext';
import { AppLayout } from '@/layouts/AppLayout';
import { WorkspaceRoute } from '@/features/workspaces/WorkspaceRoute';
import { GuestRoute, ProtectedRoute } from './guards';

const LoginPage = lazy(() => import('@/features/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/features/auth/RegisterPage'));
const InvitePage = lazy(() => import('@/features/invitations/InvitePage'));
const InvitationsPage = lazy(() => import('@/features/invitations/InvitationsPage'));
const OnboardingPage = lazy(() => import('@/features/workspaces/OnboardingPage'));
const WorkspaceSettingsPage = lazy(() => import('@/features/workspaces/WorkspaceSettingsPage'));
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const ProjectsPage = lazy(() => import('@/features/projects/ProjectsPage'));
const ProjectPage = lazy(() => import('@/features/projects/ProjectPage'));
const MyTasksPage = lazy(() => import('@/features/tasks/MyTasksPage'));
const TeamPage = lazy(() => import('@/features/team/TeamPage'));
const MemberProfilePage = lazy(() => import('@/features/team/MemberProfilePage'));
const NotificationsPage = lazy(() => import('@/features/notifications/NotificationsPage'));
const ProfilePage = lazy(() => import('@/features/profile/ProfilePage'));
const AdminPage = lazy(() => import('@/features/admin/AdminPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

const page = (node: ReactNode) => <Suspense fallback={<Spinner />}>{node}</Suspense>;

function HomeRedirect() {
  const { current, isLoading } = useWorkspace();
  if (isLoading) return <Spinner />;
  return current ? <Navigate to={`/w/${current.id}`} replace /> : <Navigate to="/onboarding" replace />;
}

export const router = createBrowserRouter([
  {
    path: '/login',
    element: page(
      <GuestRoute>
        <LoginPage />
      </GuestRoute>,
    ),
  },
  {
    path: '/register',
    element: page(
      <GuestRoute>
        <RegisterPage />
      </GuestRoute>,
    ),
  },
  { path: '/invite/:token', element: page(<InvitePage />) },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: 'onboarding', element: <OnboardingPage /> },
      {
        path: 'w/:workspaceId',
        element: <WorkspaceRoute />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'projects', element: <ProjectsPage /> },
          { path: 'my-tasks', element: <MyTasksPage /> },
          { path: 'team', element: <TeamPage /> },
          { path: 'team/:userId', element: <MemberProfilePage /> },
          { path: 'settings', element: <WorkspaceSettingsPage /> },
        ],
      },
      { path: 'projects/:projectId', element: <ProjectPage /> },
      { path: 'invitations', element: <InvitationsPage /> },
      { path: 'notifications', element: <NotificationsPage /> },
      { path: 'profile', element: <ProfilePage /> },
      {
        path: 'admin',
        element: (
          <ProtectedRoute roles={['admin']}>
            <Outlet />
          </ProtectedRoute>
        ),
        children: [{ index: true, element: <AdminPage /> }],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
