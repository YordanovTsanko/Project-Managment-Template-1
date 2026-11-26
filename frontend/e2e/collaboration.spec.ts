import { expect, test, type Browser, type Page } from '@playwright/test';
import { column, dragTo, login } from './helpers';

/**
 * One end-to-end story across two real browser sessions:
 * PM creates a workspace + project, invites a member, the member accepts,
 * the PM assigns a task, drags it across the board, and the member sees
 * every change live (Socket.IO) — then everything survives a reload.
 */
test.describe.configure({ mode: 'serial' });

const stamp = Date.now().toString(36);
const WS = `E2E Studio ${stamp}`;
const PROJECT = `Launch site ${stamp}`;
const TASK = `Hero section ${stamp}`;

let pm: Page;
let member: Page;

async function newSession(browser: Browser, email: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, email);
  return page;
}

test.beforeAll(async ({ browser }) => {
  pm = await newSession(browser, 'pm@projecttemplate.dev');
  member = await newSession(browser, 'member@projecttemplate.dev');
});
test.afterAll(async () => {
  await pm?.context().close();
  await member?.context().close();
});

test('login shows the dashboard with real statistics', async () => {
  await expect(pm.getByRole('heading', { name: /Good (morning|afternoon|evening), Priya/ })).toBeVisible();
  await expect(pm.getByTestId('stat-total-projects')).toHaveText(/\d+/);
  await expect(pm.getByTestId('socket-status')).toHaveAttribute('data-connected', 'true');
});

test('PM creates a workspace', async () => {
  await pm.getByTestId('workspace-switcher').click();
  await pm.getByRole('menuitem', { name: 'Create workspace' }).click();
  const dialog = pm.getByRole('dialog', { name: 'Create workspace' });
  await dialog.getByRole('button', { name: 'Create workspace' }).click();
  await expect(dialog.getByRole('alert').first()).toContainText('at least 2 characters');
  await dialog.getByLabel('Workspace name').fill(WS);
  await dialog.getByLabel('Description').fill('Created by Playwright');
  await dialog.getByRole('button', { name: 'Create workspace' }).click();
  await expect(pm.getByTestId('workspace-switcher')).toContainText(WS);
  await expect(pm.getByRole('heading', { name: /Good/ })).toBeVisible();
});

test('PM creates a project', async () => {
  await pm.getByRole('button', { name: 'New project' }).click();
  const dialog = pm.getByRole('dialog', { name: 'New project' });
  await dialog.getByLabel('Project name').fill(PROJECT);
  await dialog.getByLabel('Description').fill('Marketing site relaunch');
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(pm.getByTestId('project-title')).toHaveText(PROJECT);
  await expect(pm.getByTestId('kanban-board')).toBeVisible();
});

test('PM invites a member who accepts the invitation', async () => {
  await pm.getByRole('link', { name: 'Team' }).click();
  await pm.getByTestId('invite-button').click();
  const dialog = pm.getByRole('dialog', { name: 'Invite to workspace' });
  await dialog.getByLabel('Email address').fill('member@projecttemplate.dev');
  await dialog.getByRole('button', { name: 'Send invitation' }).click();
  // SMTP is not configured: the UI must say so instead of pretending the email went out.
  await expect(dialog.getByTestId('invite-result')).toContainText('no email was sent');
  const link = await dialog.getByTestId('invite-link').inputValue();
  expect(link).toMatch(/\/invite\/[A-Za-z0-9_-]{40,}$/);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(pm.getByTestId('pending-invitations')).toContainText('member@projecttemplate.dev');

  // The member also got a live in-app notification about the invitation.
  await expect(member.locator('[data-sonner-toast]').filter({ hasText: `You were invited to ${WS}` })).toBeVisible();

  await member.goto(new URL(link).pathname);
  await expect(member.getByRole('heading', { name: `Join ${WS}` })).toBeVisible();
  await member.getByTestId('accept-invite').click();
  await expect(member.getByTestId('workspace-switcher')).toContainText(WS);

  await expect(pm.getByTestId('members-table')).toContainText('Daniel Kim');
});

test('PM adds the member to the project and assigns a task', async () => {
  await pm.getByRole('link', { name: 'Projects' }).click();
  await pm.getByTestId('project-card').filter({ hasText: PROJECT }).click();
  await pm.getByTestId('view-settings').click();
  await pm.getByRole('button', { name: 'Workspace member to add' }).click();
  await pm.getByRole('option', { name: /Daniel Kim/ }).click();
  await pm.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(pm.getByText('Member added')).toBeVisible();

  await pm.getByTestId('view-board').click();
  await pm.getByTestId('new-task').click();
  const dialog = pm.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Title').fill(TASK);
  await dialog.getByRole('button', { name: 'Priority' }).click();
  await pm.getByRole('option', { name: 'High' }).click();
  await dialog.getByRole('button', { name: 'Assignee' }).click();
  await pm.getByRole('option', { name: 'Daniel Kim' }).click();
  await dialog.getByRole('button', { name: 'Create task' }).click();
  await expect(column(pm, 'todo').getByTestId('task-card').filter({ hasText: TASK })).toBeVisible();

  // Assignment notification arrives in real time.
  await expect(member.locator('[data-sonner-toast]').filter({ hasText: `New task: ${TASK}` })).toBeVisible();
});

test('drag-and-drop moves the task, updates the other user live and persists', async () => {
  // Member opens the same board.
  await member.goto(pm.url().split('?')[0] + '?view=board');
  const memberCard = column(member, 'todo').getByTestId('task-card').filter({ hasText: TASK });
  await expect(memberCard).toBeVisible();

  const card = column(pm, 'todo').getByTestId('task-card').filter({ hasText: TASK });
  await dragTo(pm, card, pm.getByTestId('dropzone-in_progress'));
  await expect(column(pm, 'in_progress').getByTestId('task-card').filter({ hasText: TASK })).toBeVisible();

  // Real-time: the member's board updates without a reload.
  await expect(column(member, 'in_progress').getByTestId('task-card').filter({ hasText: TASK })).toBeVisible();
  await expect(column(member, 'todo').getByTestId('task-card').filter({ hasText: TASK })).toHaveCount(0);

  // Persistence: reload and the card is still in In Progress (read back from MongoDB).
  await pm.reload();
  await expect(column(pm, 'in_progress').getByTestId('task-card').filter({ hasText: TASK })).toBeVisible();
});

test('member comments; PM sees it live and the activity log records it', async () => {
  await column(pm, 'in_progress').getByTestId('task-card').filter({ hasText: TASK }).click();
  const pmDrawer = pm.getByTestId('task-drawer');
  await expect(pmDrawer.getByLabel('Title')).toHaveValue(TASK);

  await column(member, 'in_progress').getByTestId('task-card').filter({ hasText: TASK }).click();
  const drawer = member.getByTestId('task-drawer');
  // Members can change status but not priority.
  await expect(drawer.getByRole('button', { name: 'Priority' })).toBeDisabled();
  await expect(drawer.getByRole('button', { name: 'Status' })).toBeEnabled();
  await drawer.getByRole('textbox', { name: 'Comment' }).fill('Started on the hero copy.');
  await drawer.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(drawer.getByTestId('comment').filter({ hasText: 'Started on the hero copy.' })).toBeVisible();

  await expect(pmDrawer.getByTestId('comment').filter({ hasText: 'Started on the hero copy.' })).toBeVisible();
  await pm.keyboard.press('Escape');
  await pm.getByTestId('view-activity').click();
  const activity = pm.getByTestId('activity-list');
  await expect(activity).toContainText(`Daniel Kim commented on "${TASK}"`);
  await expect(activity).toContainText(`moved "${TASK}" to In Progress`);
  await expect(activity).toContainText(`assigned "${TASK}" to Daniel Kim`);
});

test('notifications: unread badge, list and mark all as read', async () => {
  await pm.getByTestId('notifications-button').click();
  await expect(pm.getByRole('menu', { name: 'Notifications' })).toContainText(`New comment on ${TASK}`);
  await pm.getByRole('button', { name: 'Mark all read' }).click();
  await expect(pm.locator('.count-badge')).toHaveCount(0);
});

test('search and filters work together on the list view', async () => {
  await pm.getByTestId('view-list').click();
  await pm.getByRole('textbox', { name: 'Search tasks' }).fill(stamp);
  await expect(pm.getByTestId('task-table').locator('tbody tr')).toHaveCount(1);
  await pm.getByRole('button', { name: 'Filter by priority' }).click();
  await pm.getByRole('option', { name: 'Low' }).click();
  await pm.keyboard.press('Escape');
  await expect(pm.getByText('No tasks match these filters')).toBeVisible();
  await pm.getByTestId('reset-filters').click();
  await expect(pm.getByTestId('task-table')).toBeVisible();
});
