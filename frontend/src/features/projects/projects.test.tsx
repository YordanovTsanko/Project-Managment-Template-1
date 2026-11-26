import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Endpoints from '@/services/endpoints';
import { fakeUser, renderWithProviders, userRef } from '@/tests/utils';
import type { Project } from '@/types';
import { ProjectFormModal } from './ProjectFormModal';

const api = vi.hoisted(() => ({ create: vi.fn(), members: vi.fn() }));
vi.mock('@/services/endpoints', async (orig) => {
  const actual = await orig<typeof Endpoints>();
  return {
    ...actual,
    projectApi: { ...actual.projectApi, create: api.create },
    workspaceApi: { ...actual.workspaceApi, members: api.members },
  };
});
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: fakeUser({ id: 'me' }) }) }));
vi.mock('@/context/WorkspaceContext', () => ({
  useWorkspace: () => ({ current: { id: 'w1', name: 'Acme', myRole: 'owner' }, canManage: true }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  api.members.mockResolvedValue({
    items: [
      { user: userRef('me', 'Me Myself'), role: 'owner' },
      { user: userRef('u2', 'Sofia Rossi'), role: 'member' },
      { user: userRef('u3', 'Liam Carter'), role: 'member' },
    ],
    meta: { page: 1, limit: 100, total: 3, totalPages: 1 },
  });
});

describe('ProjectFormModal', () => {
  it('validates dates and creates a project with selected members', async () => {
    const user = userEvent.setup();
    api.create.mockResolvedValue({ id: 'p9', name: 'Website' } as Project);
    const { router } = renderWithProviders(<ProjectFormModal open onClose={() => undefined} />, {
      route: '/w/w1',
      path: '/w/:id',
      extraRoutes: [{ path: '/projects/:id', element: <div>Project created page</div> }],
    });

    await user.type(screen.getByLabelText('Project name'), 'Website');
    await user.type(screen.getByLabelText('Start date'), '2030-05-10');
    await user.type(screen.getByLabelText('Due date'), '2030-05-01');
    await user.click(screen.getByRole('button', { name: 'Create project' }));
    expect(await screen.findAllByText('Due date must be on or after the start date')).not.toHaveLength(0);
    expect(api.create).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Due date'));
    await user.type(screen.getByLabelText('Due date'), '2030-06-01');
    await user.click(screen.getByRole('button', { name: 'Members' }));
    // The current user is excluded (added automatically by the server).
    expect(screen.queryByRole('option', { name: /Me Myself/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /Sofia Rossi/ }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Create project' }));

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    const [wsId, body] = api.create.mock.calls[0]!;
    expect(wsId).toBe('w1');
    expect(body).toMatchObject({ name: 'Website', status: 'active', memberIds: ['u2'] });
    await waitFor(() => expect(router.state.location.pathname).toBe('/projects/p9'));
  });
});
