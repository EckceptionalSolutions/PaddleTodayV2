import { expect, test, type Page } from '@playwright/test';

async function openQueue(page: Page) {
  await page.route('**/api/admin/session', route => route.fulfill({ json: { authenticated: true } }));
  await page.goto('/admin/operations/');
  await page.locator('[data-operations-tab="work"]').click();
}

test('page and search all tasks without mixing lanes or retaining cards after logout', async ({ page }) => {
  const completed = Array.from({ length: 26 }, (_, index) => ({
    id: `task-${index}`, title: `Task ${index}`, kind: 'review', lane: index === 25 ? 'done' : 'completed',
    summary: index === 25 ? '<b>Needle</b>' : 'Normal', owner: 'reviewer', priority: 'low',
  }));
  const tasks = [...completed, { ...completed[0], id: 'blocked', lane: 'blocked' }];
  await page.route('**/api/admin/operations', route => route.fulfill({ json: { snapshot: { tasks } } }));
  await page.route('**/api/admin/logout', route => route.fulfill({ json: {} }));
  await openQueue(page);
  const lane = page.locator('[data-task-lane="completed"]');
  const cards = lane.locator('.operations-task');
  await expect(cards).toHaveCount(25);
  await expect(lane.locator('[data-count]')).toHaveText('26');
  await expect(lane.getByText('Previous')).toBeDisabled();
  await lane.getByText('Next').click();
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('Task 25');
  await expect(lane.getByText('Next')).toBeDisabled();
  await expect(page.locator('[data-task-lane="blocked"] .operations-task')).toHaveCount(1);
  await lane.getByText('Previous').click();
  await expect(cards.first()).toContainText('Task 0');
  await page.getByRole('searchbox', { name: 'Search all tasks' }).fill('needle');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('<b>Needle</b>');
  await expect(page.locator('[data-task-status]')).toHaveText('1 of 27 tasks match');
  await page.locator('[data-operations-logout]').click();
  await expect(page.locator('.operations-task')).toHaveCount(0);
  await expect(page.locator('[data-task-search]')).toHaveValue('');
});

test('an unavailable snapshot does not look like an empty queue', async ({ page }) => {
  await page.route('**/api/admin/operations', route => route.fulfill({ status: 503 }));
  await openQueue(page);
  await expect(page.locator('[data-task-status]')).toContainText('unavailable');
  await expect(page.locator('[data-task-search]')).toBeDisabled();
  await expect(page.locator('.operations-kanban')).toBeHidden();
});
