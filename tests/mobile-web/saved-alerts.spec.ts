import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('saved alerts show both independent phone thresholds and distinguish email records', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:account-backup-invitation-dismissed:v1', '1');
    const slug = 'rice-creek-peltier-to-long-lake';
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify([{ slug, name: 'Rice Creek', reach: 'Peltier to Long Lake', savedAt: '2026-09-06T12:00:00Z' }]));
    localStorage.setItem('paddletoday:alert-preferences', JSON.stringify({ email: 'qa@example.test', routeAlerts: [
      { riverSlug: slug, threshold: 'strong', deliveryMethod: 'email', updatedAt: '2026-09-08T12:00:00Z' },
      { riverSlug: slug, threshold: 'strong', deliveryMethod: 'push', updatedAt: '2026-09-07T12:00:00Z' },
      { riverSlug: slug, threshold: 'good', deliveryMethod: 'push', updatedAt: '2026-09-06T12:00:00Z' },
    ] }));
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: [{ ...fixture.result,
    summary: { gaugeNow: 'QA', shortExplanation: 'Stored QA fixture' }, liveData: { overall: 'stale', summary: 'QA' },
  }] } }));
  await page.goto('/saved?tab=alerts');
  const summary = page.getByText('Phone alerts: Good, Strong · Email alerts: Strong', { exact: true });
  await expect(summary).toBeVisible();
  await expect(page.getByText(/Delivery is unconfirmed/)).toBeVisible();
  const bell = page.getByRole('button', { name: /^Phone alerts for Rice Creek:/ });
  await expect(bell).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: /^Good phone alert/ })).toHaveCount(0);
  await bell.click();
  await expect(bell).toHaveAttribute('aria-expanded', 'true');
  for (const threshold of ['Good', 'Strong']) {
    const button = page.getByRole('button', { name: `${threshold} phone alert for Rice Creek: ${fixture.result.river.reach}`, exact: true });
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(button).toContainText(`${threshold} · Saved`);
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  await page.screenshot({ path: `tmp/saved-multiple-alerts-${page.viewportSize()!.width}.png` });
  await page.reload();
  await expect(summary).toBeVisible();
});

test('saved alert controls identify their route and retain the current selection when setup is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:account-backup-invitation-dismissed:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify([{
      slug: 'rice-creek-peltier-to-long-lake', name: 'Rice Creek', reach: 'Peltier to Long Lake',
      savedAt: '2026-09-06T12:00:00.000Z',
    }]));
    localStorage.setItem('paddletoday:alert-preferences', JSON.stringify({ email: '', routeAlerts: [{
      riverSlug: 'rice-creek-peltier-to-long-lake', threshold: 'good', deliveryMethod: 'push', updatedAt: '2026-09-06T12:00:00.000Z',
    }] }));
  });
  let submissions = 0;
  await page.route('**/api/**', (route) => {
    if (route.request().method() === 'POST') submissions += 1;
    return route.fulfill({ status: 503, json: { error: 'offline' } });
  });
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', (route) => fulfillMobile(route, { json: { rivers: [{
    ...fixture.result,
    summary: { gaugeNow: 'Check source', shortExplanation: 'Local QA fixture: conditions are not current.' },
    liveData: { overall: 'stale', summary: 'Local QA fixture: check current conditions.' },
  }] } }));
  await page.goto('/saved');
  const navigation = page.getByRole('tablist').filter({ has: page.getByRole('tab', { name: 'Today', exact: true }) });
  for (const name of ['Today', 'Explore', 'Weekend', 'Saved routes', 'More']) {
    await expect(navigation.getByRole('tab', { name, exact: true })).toBeVisible();
  }
  const sections = page.getByRole('tablist', { name: 'Saved route sections', exact: true });
  const routesTab = sections.getByRole('tab', { name: 'Saved routes', exact: true });
  const alertsTab = sections.getByRole('tab', { name: 'Alerts', exact: true });
  const offlineTab = sections.getByRole('tab', { name: 'Offline', exact: true });
  await expect(routesTab).toHaveAttribute('tabindex', '0');
  await expect(alertsTab).toHaveAttribute('tabindex', '-1');
  await routesTab.press('ArrowLeft');
  await expect(offlineTab).toBeFocused();
  await expect(offlineTab).toHaveAttribute('aria-selected', 'true');
  await offlineTab.press('ArrowRight');
  await expect(routesTab).toBeFocused();
  await routesTab.press('End');
  await expect(offlineTab).toBeFocused();
  await offlineTab.press('Home');
  await expect(routesTab).toBeFocused();
  await routesTab.press('ArrowRight');
  await expect(alertsTab).toHaveAttribute('tabindex', '0');
  await expect(routesTab).toHaveAttribute('tabindex', '-1');
  await page.getByRole('button', { name: /^Phone alerts for Rice Creek:/ }).press('Enter');
  const good = page.getByRole('button', { name: `Good phone alert for Rice Creek: ${fixture.result.river.reach}`, exact: true });
  const strong = page.getByRole('button', { name: `Strong phone alert for Rice Creek: ${fixture.result.river.reach}`, exact: true });
  await expect(good).toHaveAttribute('aria-pressed', 'true');
  await expect(strong).toHaveAttribute('aria-pressed', 'false');
  expect((await strong.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await strong.press('Enter');
  await expect(page.getByText('Phone alerts are not available on web.', { exact: true })).toBeVisible();
  await expect(good).toBeEnabled();
  await expect(strong).toBeEnabled();
  await expect(strong).toHaveAttribute('aria-busy', 'false');
  await expect(good).toHaveAttribute('aria-pressed', 'true');
  await good.click();
  await expect(page.getByText(/Turn off Good alerts/)).toBeVisible();
  const keep = page.getByRole('button', { name: 'Keep alert', exact: true });
  const stop = page.getByRole('button', { name: 'Turn off', exact: true });
  await expect(stop).toHaveText('Turn off');
  await stop.scrollIntoViewIfNeeded();
  await expect(stop).toBeInViewport({ ratio: 1 });
  const bounds = await Promise.all([keep.boundingBox(), stop.boundingBox()]);
  for (const button of bounds) {
    expect(button!.width).toBeGreaterThanOrEqual(116);
    expect(button!.height).toBeGreaterThanOrEqual(44);
  }
  await keep.click();
  await expect(good).toHaveAttribute('aria-pressed', 'true');
  await good.click();
  await page.getByRole('button', { name: 'Turn off', exact: true }).click();
  await expect(page.getByText(/Use the phone that received this alert/)).toBeVisible();
  await expect(good).toHaveAttribute('aria-pressed', 'true');
  await expect(good).toHaveAttribute('aria-busy', 'false');
  expect(submissions).toBe(0);
});
