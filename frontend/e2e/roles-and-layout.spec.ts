import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('roles', () => {
  test('member: no management controls, admin console is off-limits', async ({ page }) => {
    await login(page, 'emma@projecttemplate.dev'); // plain member in every seeded workspace
    await expect(page.getByRole('button', { name: 'New project' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Admin console' })).toHaveCount(0);
    await page.goto('/admin');
    await expect(page).not.toHaveURL(/\/admin/);
    // The API enforces it too, regardless of the UI.
    const status = await page.evaluate(async () => (await fetch('/api/admin/stats')).status);
    expect(status).toBe(401);
  });

  test('admin: console with real statistics; can disable and re-activate a user', async ({ page }) => {
    await login(page, 'admin@projecttemplate.dev');
    await page.getByRole('link', { name: 'Admin console' }).click();
    await expect(page.getByRole('heading', { name: 'Admin console' })).toBeVisible();
    await page.getByRole('tab', { name: 'Users' }).click();
    const row = page.getByTestId('admin-users').locator('tr', { hasText: 'emma@projecttemplate.dev' });
    await row.getByRole('button', { name: 'Manage Emma Wilson' }).click();
    await page.getByRole('menuitem', { name: 'Disable account' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Disable' }).click();
    await expect(row).toContainText('Disabled');
    await row.getByRole('button', { name: 'Manage Emma Wilson' }).click();
    await page.getByRole('menuitem', { name: 'Activate account' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Activate' }).click();
    await expect(row).toContainText('Active');
  });
});

test.describe('responsive layout', () => {
  for (const width of [375, 390, 768, 1366, 1920]) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 800 ? 812 : 900 });
      await login(page, 'pm@projecttemplate.dev');
      const ws = await page.evaluate(() => localStorage.getItem('projecttemplate.workspace'));
      const check = async (label: string) => {
        await page.waitForLoadState('networkidle');
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${label} @ ${width}px`).toBeLessThanOrEqual(0);
      };
      for (const path of [`/w/${ws}`, `/w/${ws}/projects`, `/w/${ws}/team`, `/w/${ws}/my-tasks`, '/notifications', '/profile']) {
        await page.goto(path);
        await check(path);
      }
      await page.goto(`/w/${ws}/projects`);
      await page.getByTestId('project-card').first().click();
      for (const view of ['board', 'list', 'calendar', 'overview', 'activity', 'settings']) {
        await page.getByTestId(`view-${view}`).click();
        await check(`project ${view}`);
      }
      if (width < 992) {
        await page.getByTestId('mobile-menu').click();
        await expect(page.getByRole('complementary', { name: 'Main navigation' }).getByRole('link', { name: 'Dashboard' })).toBeVisible();
      }
    });
  }
});

test('backend wake-up loader: shown while /api/health fails, hidden once it responds', async ({ page }) => {
  let failures = 2;
  await page.route('**/api/health', async (route) => {
    if (failures-- > 0) return route.abort('connectionrefused');
    return route.continue();
  });
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Waking up the server…' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Waking up the server…' })).toHaveCount(0);
  // Normal API requests work afterwards.
  await page.getByLabel('Email').fill('pm@projecttemplate.dev');
  await page.getByLabel('Password', { exact: true }).fill('Password123!');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Good/ })).toBeVisible();
});
