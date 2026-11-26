import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Endpoints from '@/services/endpoints';
import { fakeTask, renderWithProviders, userRef } from '@/tests/utils';
import type { TaskFilters } from '@/services/endpoints';
import { group, resolveDrop } from './boardLogic';
import { KanbanBoard } from './KanbanBoard';
import { TaskFilterBar } from './TaskFilterBar';
import { TaskFormModal } from './TaskFormModal';
import { matchesFilters, useTaskFilters } from './useTaskFilters';

const api = vi.hoisted(() => ({ create: vi.fn(), move: vi.fn() }));
vi.mock('@/services/endpoints', async (orig) => {
  const actual = await orig<typeof Endpoints>();
  return { ...actual, taskApi: { ...actual.taskApi, create: api.create, move: api.move } };
});

beforeEach(() => vi.clearAllMocks());

describe('board drop logic', () => {
  const a = fakeTask({ title: 'A', status: 'todo', position: 1 });
  const b = fakeTask({ title: 'B', status: 'todo', position: 2 });
  const c = fakeTask({ title: 'C', status: 'todo', position: 3 });
  const d = fakeTask({ title: 'D', status: 'done', position: 1 });
  const original = group([a, b, c, d]);

  it('groups tasks into columns ordered by position', () => {
    expect(original.todo.map((t) => t.title)).toEqual(['A', 'B', 'C']);
    expect(original.done.map((t) => t.title)).toEqual(['D']);
    expect(original.in_progress).toEqual([]);
  });

  it('reorders within a column and reports the new neighbours', () => {
    const drop = resolveDrop(original, original, c.id, a.id)!;
    expect(drop.list.map((t) => t.title)).toEqual(['C', 'A', 'B']);
    expect(drop).toMatchObject({ status: 'todo', prevTaskId: null, nextTaskId: a.id, unchanged: false });
  });

  it('handles a move into another column (applied during drag-over)', () => {
    const live = { ...original, todo: [a, c], done: [d, { ...b, status: 'done' as const }] };
    const drop = resolveDrop(live, original, b.id, 'done')!;
    expect(drop).toMatchObject({ status: 'done', prevTaskId: d.id, nextTaskId: null, unchanged: false });
  });

  it('detects drops that change nothing', () => {
    expect(resolveDrop(original, original, b.id, b.id)!.unchanged).toBe(true);
  });
});

describe('client-side filters', () => {
  const me = 'u-me';
  const tasks = [
    fakeTask({ title: 'Login page', priority: 'high', labels: ['frontend'], assignee: userRef(me, 'Me') }),
    fakeTask({ title: 'API rate limits', priority: 'urgent', labels: ['backend', 'security'], status: 'in_progress' }),
    fakeTask({ title: 'Docs', priority: 'low', status: 'done', dueDate: '2020-01-01T00:00:00.000Z' }),
  ];
  const run = (f: TaskFilters) => tasks.filter((t) => matchesFilters(t, f, me)).map((t) => t.title);

  it('combines search with filters', () => {
    expect(run({ q: 'login' })).toEqual(['Login page']);
    expect(run({ labels: ['backend', 'security'] })).toEqual(['API rate limits']);
    expect(run({ priority: ['high', 'urgent'], status: ['todo'] })).toEqual(['Login page']);
    expect(run({ assignee: 'me' })).toEqual(['Login page']);
    expect(run({ assignee: 'unassigned', q: 'docs' })).toEqual(['Docs']);
    expect(run({ due: 'overdue' })).toEqual([]); // done tasks are never overdue
    expect(run({ due: 'none' })).toEqual(['Login page', 'API rate limits']);
    expect(run({})).toHaveLength(3);
  });
});

function FilterHarness() {
  const state = useTaskFilters();
  return (
    <>
      <TaskFilterBar state={state} members={[userRef('u2', 'Sofia Rossi')]} labels={['design', 'frontend']} />
      <output data-testid="filters">{JSON.stringify(state.filters)}</output>
    </>
  );
}

describe('TaskFilterBar', () => {
  it('writes filters to the URL, combines them and resets to defaults', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<FilterHarness />, { route: '/projects/p1?view=list', path: '/projects/:id' });

    await user.click(screen.getByRole('button', { name: 'Filter by priority' }));
    await user.click(screen.getByRole('option', { name: 'Urgent' }));
    await user.click(screen.getByRole('option', { name: 'High' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Filter by assignee' }));
    await user.click(screen.getByRole('option', { name: 'Sofia Rossi' }));
    await user.type(screen.getByRole('textbox', { name: 'Search tasks' }), 'hero');

    await waitFor(() => expect(router.state.location.search).toContain('q=hero'));
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get('priority')).toBe('urgent,high');
    expect(params.get('assignee')).toBe('u2');
    expect(params.get('view')).toBe('list'); // unrelated params are preserved

    await user.click(screen.getByTestId('reset-filters'));
    await waitFor(() => expect(router.state.location.search).toBe('?view=list'));
    expect(screen.getByRole('textbox', { name: 'Search tasks' })).toHaveValue('');
  });
});

describe('KanbanBoard', () => {
  it('renders the four columns with counts and opens a task on click', async () => {
    const onOpen = vi.fn();
    const tasks = [
      fakeTask({ title: 'Write spec', status: 'todo', priority: 'urgent', labels: ['docs'], dueDate: '2020-01-01T10:00:00.000Z' }),
      fakeTask({ title: 'Build API', status: 'in_progress', assignee: userRef('u2', 'Sofia Rossi') }),
      fakeTask({ title: 'Ship it', status: 'done' }),
    ];
    renderWithProviders(<KanbanBoard projectId="p1" tasks={tasks} canCreate readOnly={false} onOpen={onOpen} onAdd={() => undefined} />);
    for (const [status, count] of [
      ['todo', 1],
      ['in_progress', 1],
      ['in_review', 0],
      ['done', 1],
    ] as const) {
      expect(within(screen.getByTestId(`column-${status}`)).queryAllByTestId('task-card')).toHaveLength(count);
    }
    expect(within(screen.getByTestId('column-in_review')).getByText('Drop tasks here')).toBeInTheDocument();
    const card = screen.getByText('Write spec').closest('[data-testid=task-card]')!;
    expect(card).toHaveTextContent('docs');
    expect(card.querySelector('.due')).toHaveClass('is-overdue');
    await userEvent.click(card);
    expect(onOpen).toHaveBeenCalledWith(tasks[0]!.id);
  });

  it('hides "add task" buttons for members and read-only projects', () => {
    renderWithProviders(
      <KanbanBoard projectId="p1" tasks={[]} canCreate={false} readOnly={false} onOpen={() => undefined} onAdd={() => undefined} />,
    );
    expect(screen.queryByRole('button', { name: /Add task to/ })).not.toBeInTheDocument();
  });
});

describe('TaskFormModal', () => {
  it('validates and creates a task with the selected values', async () => {
    const user = userEvent.setup();
    api.create.mockResolvedValue(fakeTask({ title: 'Design login' }));
    const onClose = vi.fn();
    renderWithProviders(
      <TaskFormModal open onClose={onClose} projectId="p1" members={[userRef('u2', 'Sofia Rossi')]} defaultStatus="in_progress" />,
    );

    await user.click(screen.getByRole('button', { name: 'Create task' }));
    expect(await screen.findAllByText('Title must be at least 2 characters')).toHaveLength(2);
    expect(api.create).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Title'), 'Design login');
    await user.click(screen.getByRole('button', { name: 'Priority' }));
    await user.click(screen.getByRole('option', { name: 'Urgent' }));
    await user.click(screen.getByRole('button', { name: 'Assignee' }));
    await user.click(screen.getByRole('option', { name: 'Sofia Rossi' }));
    await user.type(screen.getByRole('textbox', { name: 'Add label' }), 'UX{Enter}design{Enter}');
    await user.type(screen.getByLabelText('Due date'), '2030-01-15');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    const [projectId, body] = api.create.mock.calls[0]!;
    expect(projectId).toBe('p1');
    expect(body).toMatchObject({
      title: 'Design login',
      status: 'in_progress',
      priority: 'urgent',
      assignee: 'u2',
      labels: ['ux', 'design'],
    });
    expect(new Date(body.dueDate).getFullYear()).toBe(2030);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
