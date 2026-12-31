import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

for (const query of ['Quarry Road', 'Quarry Road to Long Lake', 'Rice Creek']) {
  test(`guest search for ${query} opens ${query === 'Rice Creek' ? 'the hub' : 'the requested reach for a save'}`, async ({ page }) => {
    const detail = structuredClone(fixture);
    detail.result.river.reach = 'Quarry Road to Long Lake';
    const row = { ...detail.result, summary: { gaugeNow: 'QA', shortExplanation: 'QA' } };
    const sibling = query === row.river.reach ? 'Long Lake to Quarry Road' : 'Upper Creek';
    const rivers = [row, { ...row, score: 99, river: { ...row.river, slug: 'rice-creek-upper', reach: sibling } }];
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    const fulfill = await installMobileBoardFixtures(page, rivers);
    await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, { json: { rivers } }));
    await page.route(`**/api/rivers/${row.river.slug}.json*`, route => route.fulfill({ json: detail }));
    await page.goto('/welcome');
    await page.getByRole('button', { name: 'Browse all routes', exact: true }).click();
    await page.getByRole('tab').getByText('Today', { exact: true }).click();
    await page.getByRole('button', { name: 'Search for a river or route' }).click();
    const search = page.getByRole('textbox', { name: 'Search rivers and routes' });
    await search.fill(query);
    const result = page.getByRole('button', { name: /^View Rice Creek:/ });
    await expect(result).toHaveCount(1);
    if (query === 'Rice Creek') {
      await expect(result).toContainText('2 routes');
      await search.press('Enter');
      await expect(page).toHaveURL(/\/river-hub\/rice-creek(?:\?|$)/);
      return;
    }
    await expect(result).toContainText('1 matching route');
    await result.click();
    await expect(page).toHaveURL(new RegExp('/river/' + row.river.slug + '(?:[?]|$)'));
    await page.getByRole('button', { name: /^Bookmark route: Rice Creek/ }).click();
    await page.getByRole('button', { name: 'Open Saved', exact: true }).click();
    await page.getByRole('button', { name: /^Route options: Rice Creek/ }).click();
    await expect(page.getByRole('button', { name: /^Remove saved route: Rice Creek/ })).toBeEnabled();
    await page.getByRole('button', { name: 'Close route options' }).click();
  });
}

test('Today route search opens by keyboard, clears queries, and opens a result', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 45.08, longitude: -93.2, label: 'Test city', source: 'search' }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let detailRequests = 0;
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', async route => {
    detailRequests++;
    await held;
    await route.fulfill({ json: fixture });
  });
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', (route) => fulfillMobile(route, { json: { rivers: [{
    ...fixture.result, summary: { cardText: 'Local QA fixture', shortExplanation: 'Conditions withheld', rawSignalLine: '', gaugeNow: '', confidenceText: '', freshnessText: '', primaryFactor: '', secondaryFactor: '' },
  }] } }));
  await page.route('**/gallery/**', (route) => route.abort());
  await page.goto('/');
  const open = page.getByRole('button', { name: 'Search for a river or route', exact: true });
  await expect(open).toBeInViewport({ ratio: 1 });
  await open.press('Space');
  const dialog = page.getByRole('dialog');
  const search = dialog.getByRole('textbox', { name: 'Search rivers and routes', exact: true });
  await expect(search).toBeFocused();
  await search.fill('abandoned search');
  await dialog.getByRole('button', { name: 'Close route search' }).click();
  await expect(dialog).toBeHidden();
  await open.click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await search.fill('unmatched QA route');
  await expect(dialog.getByText('No route found', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Open Explore map', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Request a Route', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Clear search', exact: true }).press('Space');
  await expect(search).toHaveValue('');
  await search.fill('Rice Creek');
  await dialog.getByRole('button', { name: `View Rice Creek: ${fixture.result.river.reach}`, exact: true }).press('Space');
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/river\/rice-creek-peltier-to-long-lake/);
  try {
    await expect(page.getByTestId('route-preview')).toContainText('15.2 mi');
    await expect(page.getByText('Loading current conditions…')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show Access section' })).toHaveCount(0);
    await expect.poll(() => detailRequests).toBe(1);
  } finally {
    release();
  }
  await expect(page.getByRole('button', { name: 'Show Access section' }).first()).toBeVisible();
  await expect(page.getByTestId('route-preview')).toHaveCount(0);
  expect(detailRequests).toBe(1);
});

test('Today searches accented names and keeps other rivers after grouping many matching reaches', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 45.08, longitude: -93.2, label: 'Test city', source: 'search' }));
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const rivers = Array.from({ length: 23 }, (_, index) => ({ ...fixture.result,
    river: { ...fixture.result.river, slug: `search-group-${index}`, riverId: index < 22 ? 'many-reaches' : 'another-river',
      name: index < 22 ? 'Rivière' : 'Rivière du nord', reach: `Access ${index}` },
    summary: { shortExplanation: 'QA', gaugeNow: 'QA' },
  }));
  const requests: URL[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/mobile/')) requests.push(url);
  });
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Search for a river or route', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Search rivers and routes', exact: true }).fill('RIVIERE');
  await expect(dialog.getByRole('button', { name: /^View Rivière:/ })).toHaveCount(1);
  await expect(dialog.getByRole('button', { name: 'View Rivière du nord: Access 22', exact: true })).toBeVisible();
  await expect(dialog.getByText(/22 routes/)).toHaveCount(1);
  expect(requests.some(url => url.pathname.endsWith('/search-index.json'))).toBe(true);
  await expect.poll(() => requests.filter(url => url.pathname.endsWith('/explore.json')).length).toBe(1);
  const explore = requests.filter(url => url.pathname.endsWith('/explore.json'));
  expect(explore).toHaveLength(1);
  expect(explore[0].searchParams.get('slugs')?.split(',')).toHaveLength(2);
});
