import { expect, test } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('call filters follow the view and nearby arrows wrap within the matching routes', async ({ page }) => {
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
  const filters = button(/active filters?$/);
  const apply = async (label: string, count: number) => {
    await filters.click();
    await button(label).click();
    await button('Show ' + count + (count === 1 ? ' route' : ' routes')).click();
  };
  await expect(page.getByText('3 routes', { exact: true })).toBeVisible();
  await expect(button('Show Watch calls')).toHaveCount(0);
  await expect(button('Reset all Explore filters')).toHaveCount(0);
  await apply('Watch closely', 2);
  await expect(filters).toContainText('Watch');
  await expect(page.getByText('2 routes', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
  await button(/^Rum River,/).first().focus();
  await button(/^Rum River,/).first().press('Enter');
  await expect(page.getByText('Route 1 of 2')).toBeVisible();
  await button('Next route').click();
  await expect(button(/^Open route: Cannon River,/)).toBeVisible();
  await expect(page.getByText('Route 2 of 2')).toBeVisible();
  await button('Next route').click();
  await expect(button(/^Open route: Rum River,/)).toBeVisible();
  await button('Previous route').click();
  await expect(button(/^Open route: Cannon River,/)).toBeVisible();
  await button('Close route preview').click();
  await page.getByRole('tab', { name: 'list view' }).click();
  await expect(filters).toContainText('Watch');
  await expect(button(/^Open route: Rice Creek,/)).toHaveCount(0);
  await apply('Paddle', 1);
  await expect(button(/^Open route: Rice Creek,/)).toBeVisible();
  await expect(button(/^Open route: Cannon River,/)).toHaveCount(0);
  await apply('Any call', 3);
  await expect(page.getByText('3 routes')).toBeVisible();
  await page.screenshot({ path: 'tmp/explore-cards-' + page.viewportSize()!.width + '.png' });
  await page.getByRole('tab', { name: 'map view' }).click();
  await expect(button('Show all calls')).toHaveCount(0);
  await button(/^Change planning location/).click();
  await expect(button('Within 100 mi · Search nationwide')).toBeVisible();
});
