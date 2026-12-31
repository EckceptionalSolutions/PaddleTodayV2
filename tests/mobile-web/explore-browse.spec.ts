import { expect, test } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('quick calls follow the view and nearby arrows wrap within the matching routes', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({
      latitude: 44.98, longitude: -93.27, label: 'Minneapolis, Minnesota', source: 'search',
    }));
  });
  const generatedAt = new Date().toISOString();
  const rivers = ['Rice Creek', 'Rum River', 'Cannon River'].map((name, index) => ({
    ...fixture.result, generatedAt, rating: index ? 'Fair' : 'Good', score: index ? 60 : 90,
    river: { ...fixture.result.river, name, riverId: 'browse-' + index, slug: 'browse-' + index },
    summary: { shortExplanation: 'QA fixture', gaugeNow: 'QA' },
    readiness: { status: index ? 'verify' : 'ready', reason: 'Recheck conditions.' },
    liveData: { overall: 'live', summary: 'QA', gaugeState: 'live', weatherState: 'live' },
  }));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/explore.json**', route => fulfill(route, { json: { generatedAt, rivers } }));
  await page.goto('/explore?intent=best-nearby');
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  const watch = button('Show Watch calls');
  await expect(page.getByText('All calls · 3 routes · 3 rivers')).toBeVisible();
  await watch.click();
  await expect(watch).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Watch · 2 routes · 2 rivers')).toBeVisible();
  await button(/^Rum River,/).first().press('Enter');
  await expect(page.getByText('Route 1 of 2')).toBeVisible();
  await button('Next route').click();
  await expect(button(/^Open route: Cannon River,/)).toBeVisible();
  await expect(page.getByText('Route 2 of 2')).toBeVisible();
  await button('Next route').click();
  await expect(button(/^Open route: Rum River,/)).toBeVisible();
  await button('Previous route').click();
  await expect(button(/^Open route: Cannon River,/)).toBeVisible();
  await button('Close route drawer').click();
  await page.getByRole('tab', { name: 'list view' }).click();
  await expect(watch).toHaveAttribute('aria-pressed', 'true');
  await expect(button(/^Open route: Rice Creek,/)).toHaveCount(0);
  await button('Show Paddle calls').click();
  await expect(button(/^Open route: Rice Creek,/)).toBeVisible();
  await expect(button(/^Open route: Cannon River,/)).toHaveCount(0);
  await button('Show all calls').click();
  await expect(page.getByText('All calls · 3 routes · 3 rivers')).toBeVisible();
  await page.screenshot({ path: 'tmp/explore-cards-' + page.viewportSize()!.width + '.png' });
  await page.getByRole('tab', { name: 'map view' }).click();
  await expect(button('Show all calls')).toHaveAttribute('aria-pressed', 'true');
  await expect(button('Within 100 mi · Search nationwide')).toBeVisible();
});
