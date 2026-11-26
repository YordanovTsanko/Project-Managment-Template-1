import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { ThemeProvider } from '@/context/ThemeContext';
import type { Task, User, UserRef } from '@/types';

export function renderWithProviders(ui: ReactElement, { route = '/', path = '/', extraRoutes = [] as RouteObject[] } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const router = createMemoryRouter([{ path, element: ui }, ...extraRoutes], { initialEntries: [route] });
  const utils = render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return { ...utils, router, client };
}

export const userRef = (id: string, name: string): UserRef => ({ id, name, email: `${id}@test.dev`, avatar: null });

export const fakeUser = (over: Partial<User> = {}): User => ({
  ...userRef('u1', 'Test User'),
  role: 'project_manager',
  isActive: true,
  bio: '',
  jobTitle: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

let n = 0;
export function fakeTask(over: Partial<Task> = {}): Task {
  n++;
  return {
    id: `t${n}`,
    workspace: 'w1',
    project: 'p1',
    title: `Task ${n}`,
    description: '',
    status: 'todo',
    priority: 'medium',
    assignee: null,
    creator: userRef('u1', 'Test User'),
    startDate: null,
    dueDate: null,
    labels: [],
    position: n * 1024,
    attachments: [],
    commentCount: 0,
    completedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
}
