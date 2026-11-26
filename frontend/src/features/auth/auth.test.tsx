import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GuestRoute, ProtectedRoute } from '@/routes/guards';
import { fakeUser, renderWithProviders } from '@/tests/utils';
import LoginPage from './LoginPage';
import RegisterPage from './RegisterPage';

const auth = {
  status: 'guest' as 'guest' | 'authenticated' | 'loading',
  user: null as ReturnType<typeof fakeUser> | null,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  setUser: vi.fn(),
  setSession: vi.fn(),
};
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));

function apiError(status: number, code: string, message: string, details?: Array<{ path: string; message: string }>) {
  const err = new AxiosError(message, 'ERR', undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { success: false, error: { code, message, details } },
  });
  return err;
}

beforeEach(() => {
  auth.status = 'guest';
  auth.user = null;
  vi.clearAllMocks();
});

describe('LoginPage', () => {
  it('validates input on the client before calling the API', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findAllByText('Email is required')).toHaveLength(2); // field + summary
    expect(screen.getAllByText('Password is required')).toHaveLength(2);
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(auth.login).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findAllByText('Enter a valid email address')).not.toHaveLength(0);
  });

  it('signs in and redirects to the requested page', async () => {
    const user = userEvent.setup();
    auth.login.mockResolvedValue(fakeUser());
    const { router } = renderWithProviders(<LoginPage />, {
      route: '/login?next=%2Fprojects%2Fabc',
      path: '/login',
      extraRoutes: [{ path: '/projects/:id', element: <div>Project page</div> }],
    });
    await user.type(screen.getByLabelText('Email'), 'pm@projecttemplate.dev');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/projects/abc'));
    expect(auth.login).toHaveBeenCalledWith('pm@projecttemplate.dev', 'Password123!');
  });

  it('shows server errors in the summary', async () => {
    const user = userEvent.setup();
    auth.login.mockRejectedValue(apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'));
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await user.type(screen.getByLabelText('Email'), 'pm@projecttemplate.dev');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('never redirects to external URLs', async () => {
    const user = userEvent.setup();
    auth.login.mockResolvedValue(fakeUser());
    const { router } = renderWithProviders(<LoginPage />, {
      route: '/login?next=%2F%2Fevil.com',
      path: '/login',
      extraRoutes: [{ path: '/', element: <div>Home</div> }],
    });
    await user.type(screen.getByLabelText('Email'), 'pm@projecttemplate.dev');
    await user.type(screen.getByLabelText('Password'), 'x');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });
});

describe('RegisterPage', () => {
  it('enforces password rules and matching confirmation', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterPage />, { route: '/register', path: '/register' });
    await user.type(screen.getByLabelText('Full name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Work email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.type(screen.getByLabelText('Confirm password'), 'different');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findAllByText('Password must be at least 8 characters')).not.toHaveLength(0);
    expect(screen.getAllByText('Passwords do not match')).not.toHaveLength(0);
    expect(screen.getByLabelText('Full name')).not.toHaveAttribute('aria-invalid');
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('maps a duplicate-email conflict onto the email field', async () => {
    const user = userEvent.setup();
    auth.register.mockRejectedValue(apiError(409, 'CONFLICT', 'An account with this email already exists'));
    renderWithProviders(<RegisterPage />, { route: '/register', path: '/register' });
    await user.type(screen.getByLabelText('Full name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Work email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.type(screen.getByLabelText('Confirm password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(screen.getByLabelText('Work email')).toHaveAttribute('aria-invalid', 'true'));
    expect(auth.register).toHaveBeenCalledWith('Ada Lovelace', 'ada@example.com', 'secret123');
  });
});

describe('route guards', () => {
  it('redirects guests from protected routes to /login with a return path', async () => {
    const { router } = renderWithProviders(
      <ProtectedRoute>
        <div>Secret</div>
      </ProtectedRoute>,
      { route: '/projects/1?view=board', path: '/projects/:id', extraRoutes: [{ path: '/login', element: <div>Login screen</div> }] },
    );
    expect(await screen.findByText('Login screen')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?next=%2Fprojects%2F1%3Fview%3Dboard');
  });

  it('renders protected content for authenticated users and enforces roles', async () => {
    auth.status = 'authenticated';
    auth.user = fakeUser({ role: 'member' });
    renderWithProviders(
      <ProtectedRoute roles={['admin']}>
        <div>Admin area</div>
      </ProtectedRoute>,
      { route: '/admin', path: '/admin', extraRoutes: [{ path: '/', element: <div>Home</div> }] },
    );
    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(screen.queryByText('Admin area')).not.toBeInTheDocument();
  });

  it('sends signed-in users away from guest pages', async () => {
    auth.status = 'authenticated';
    auth.user = fakeUser();
    renderWithProviders(
      <GuestRoute>
        <div>Login form</div>
      </GuestRoute>,
      { route: '/login', path: '/login', extraRoutes: [{ path: '/', element: <div>Dashboard</div> }] },
    );
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  });
});
