import { expect, test } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('trip planning selects an individual reach using only scoped route cards', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const rivers = Array.from({ length: 12 }, (_, i) => ({
    ...fixture.result, river: { ...fixture.result.river, slug: 'reach-' + i, riverId: 'rice-creek',
      reach: 'Landing ' + String(i).padStart(2, '0') + (i >= 8 ? ' OxbowLanding' : '') }, summary: { shortExplanation: 'QA', gaugeNow: 'QA' },
  }));
  const fulfill = await installMobileBoardFixtures(page, rivers);
  let release!: () => void;
  const holdConditions = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/mobile/explore.json**', async route => {
    await holdConditions;
    await fulfill(route, { json: { rivers } });
  });
  const requests: URL[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/mobile/')) requests.push(url);
  });
  await page.goto('/trips');
  await page.getByRole('button', { name: 'Choose a route', exact: true }).click();
  await page.getByRole('button', { name: 'Choose app route', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Search rivers and routes' }).fill('Rice Creek');
  await expect(dialog.getByRole('button', { name: /^Choose Rice Creek:/ })).toHaveCount(10);
  const result = dialog.getByRole('button', { name: 'Choose Rice Creek: Landing 01' });
  await expect(result).toBeVisible();
  await expect(result).toBeDisabled();
  release();
  await expect(result).toBeEnabled();
  await dialog.getByRole('textbox', { name: 'Search rivers and routes' }).fill('OxbowLanding');
  const east = dialog.getByRole('button', { name: 'Choose Rice Creek: Landing 11 OxbowLanding', exact: true });
  await expect(east).toBeEnabled();
  await east.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Rice Creek.*Landing 11 OxbowLanding/).first()).toBeVisible();
  expect(requests.some(url => url.pathname.endsWith('/search-index.json'))).toBe(true);
  const cards = requests.filter(url => /\/(catalog|explore)\.json$/.test(url.pathname));
  expect(cards.every(url => url.searchParams.has('slugs'))).toBe(true);
  const scopes = cards.filter(url => url.pathname.endsWith('/explore.json')).map(url => url.searchParams.get('slugs')!.split(','));
  expect(scopes[0]).toHaveLength(10);
  expect(scopes.slice(1)).toEqual([['reach-10', 'reach-11']]);
});
