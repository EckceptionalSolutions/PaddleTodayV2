import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

for (const resume of [false, true]) {
  test(`a landmark in a ${resume ? 'saved draft' : 'route link'} stays out of both access pickers`, async ({ page }) => {
    const river = fixture.result.river;
    const accessPoints = river.accessPoints.map(point => point.id === 'george-watch-lake'
      ? { ...point, accessPointRole: 'navigation-waypoint' } : point);
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', route => route.fulfill({
      json: { ...fixture, result: { ...fixture.result, river: { ...river, accessPoints } } },
    }));
    await page.goto('/river/rice-creek-peltier-to-long-lake?putin=peltier-lake&takeout=george-watch-lake' + (resume ? '&prepare=resume' : ''));
    await expect(page.getByText(resume ? /This draft.s access points/ : /This link uses a navigation landmark/)).toBeVisible();
    await expect(page.getByText('Shuttle directions', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Review published access' }).click();
    await expect(page.getByText(/George Watch Lake .*Navigation only/)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const label of ['Put-in', 'Take-out']) {
      await page.getByRole('button', { name: new RegExp('Select ' + label + ', currently') }).click();
      await expect(page.getByLabel(label + ': Aqua Lane / Rice Lake carry-in', { exact: true })).toBeVisible();
      await expect(page.getByLabel(label + ': George Watch Lake / Wargo Nature Center', { exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: 'Close ' + label + ' selection' }).click();
    }
    await page.getByRole('button', { name: 'More route actions' }).click();
    await page.getByRole('button', { name: 'Plan this route', exact: true }).click();
    await expect(page.getByRole('dialog').getByText(/300–420 minutes/)).toBeVisible();
  });
}
