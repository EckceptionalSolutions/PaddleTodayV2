import { expect, test } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('changed routes appear once, with compact deltas, and filtering stays local', async ({ page }) => {
  const generatedAt = new Date().toISOString();
  const rivers = ['Rice Creek', 'Rum River', 'Cannon River', 'Crow River'].map((name, i) => ({
    ...fixture.result, generatedAt, rating: i < 2 ? 'Good' : 'Fair', score: i < 2 ? 83 : 64,
    readiness: { status: i < 2 ? 'ready' : i === 2 ? 'verify' : 'withheld', reason: i === 2 ? 'Rising water' : 'Gauge unavailable' },
    river: { ...fixture.result.river, slug: 'watch-' + i, name, safetyProfile: { hazards: [] }, scoreEligibility: 'scored' },
    liveData: { overall: 'live', summary: 'Live' }, summary: { gaugeNow: i < 2 ? '440 cfs' : '713 cfs', shortExplanation: 'Check the forecast' },
  }));
  const saved = rivers.map(({river: {slug, name, reach}}) => ({slug, name, reach, savedAt: generatedAt}));
  await page.addInitScript(records => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify(records));
    if (localStorage.getItem('paddletoday:saved-route-changes:v1')) return;
    const routes = Object.fromEntries(records.map((r, i) => [r.slug, {
      savedAt: r.savedAt, snapshot: {
        generatedAt: '2025-10-10T00:00:00Z', score: i === 0 ? 75 : i === 1 ? 83 : 64,
        gauge: { value: i < 2 ? 439 : i === 2 ? 653 : 713, unit: 'cfs' }, cautions: i === 3 ? ['Gauge unavailable'] : [],
      },
    }]));
    localStorage.setItem('paddletoday:saved-route-changes:v1', JSON.stringify({ version: 1, routes }));
  }, saved);
  let requests = 0;
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => {
    requests++;
    return fulfillMobile(route, { json: { generatedAt, rivers } });
  });
  await page.goto('/saved');
  await expect(page.getByRole('heading', { name: 'Changes today' })).toBeVisible();
  const rows = page.getByRole('button', { name: /^Open route:/ });
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Score +8');
  await expect(rows.nth(0)).toContainText('440 cfs');
  await expect(page.getByText('↑ 1 cfs', { exact: true })).toHaveCount(0);
  await expect(rows.nth(1)).toContainText('↑ 60 cfs');
  await expect(rows.nth(1)).toContainText('New caution · Rising water');
  await expect(rows.nth(2)).toContainText('Rum River');
  await expect(page.getByRole('button', { name: 'Skip, 0 routes' })).toBeDisabled();
  const initial = requests;
  const watch = page.getByRole('button', { name: 'Watch, 1 route' });
  await watch.click();
  await expect(watch).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Cannon River');
  await page.getByRole('button', { name: 'No call, 1 route' }).click();
  await expect(rows).toContainText('Crow River');
  await expect(rows).not.toContainText('64');
  await page.getByRole('button', { name: 'No call, 1 route' }).click();
  await expect(rows).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Changes today' })).toBeVisible();
  expect(requests).toBe(initial);
  const review = page.getByRole('button', { name: 'Mark as reviewed' });
  await page.reload();
  await expect(review).toBeVisible();
  await expect(rows.nth(0)).toContainText('Score +8');
  await review.click();
  await expect(review).toHaveCount(0);
  await page.reload();
  await expect(rows).toHaveCount(4);
  await expect(review).toHaveCount(0);
  // Rum River was not marked reviewed: its 1 cfs step remains part of the day's rise.
  rivers[1].summary.gaugeNow = '461 cfs';
  rivers[1].generatedAt = new Date(Date.now() + 1000).toISOString();
  await page.reload();
  await expect(rows.nth(0)).toContainText('Rum River');
  await expect(rows.nth(0)).toContainText('↑ 22 cfs');
  await review.click();
  await expect(review).toHaveCount(0);
  rivers[0].score = 78;
  rivers[0].generatedAt = new Date(Date.now() + 1000).toISOString();
  await page.reload();
  await expect(rows.nth(0)).toContainText('Score -5');
  await expect(review).toBeVisible();
  await page.evaluate(() => {
    const key = 'paddletoday:saved-route-changes:v1';
    const stored = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...stored, day: 'yesterday' }));
  });
  await page.reload();
  await expect(rows.nth(0)).toContainText('78');
  await expect(review).toHaveCount(0);
});

test('No call keeps missing details and distinct safety warnings in one watchlist', async ({ page }) => {
  const generatedAt = new Date().toISOString();
  const saved = ['Des Moines River', 'Cannon River', 'Comal River'].map((name, i) => ({
    slug: 'missing-' + i, name, reach: 'First landing to last landing', savedAt: generatedAt,
  }));
  const warning = 'Direct gauge data is unavailable, so this river needs a manual check today.';
  const rivers = saved.slice(0, 2).map((record, i) => ({
    ...fixture.result, generatedAt, winter: null,
    river: { ...fixture.result.river, ...record, scoreEligibility: 'scored' },
    readiness: { status: 'withheld', reason: i ? 'Take-out closed.' : 'A current gauge reading is required before Paddle Today issues launch readiness.' },
    liveData: { overall: 'unavailable', summary: warning },
    summary: { gaugeNow: 'Unavailable', shortExplanation: 'Check the gauge' },
  }));
  await page.addInitScript(records => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify(records));
  }, saved);
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => fulfillMobile(route, { json: { generatedAt, rivers } }));
  await page.goto('/saved');
  await page.getByRole('button', { name: 'No call, 3 routes' }).click();
  const row = page.getByRole('button', { name: /^Open route: Des Moines River/ });
  await expect(row).toContainText(warning);
  await expect(row).not.toContainText('A current gauge reading');
  await expect(row.getByText('Unavailable', { exact: true })).toHaveCount(0);
  const missing = page.getByRole('link', { name: /^Open Comal River:/ });
  await expect(missing).toContainText('No call');
  await expect(missing).toContainText('Route details unavailable');
  await expect(page.getByRole('button', { name: /^Route options: Comal River/ })).toBeVisible();
  await page.getByRole('button', { name: 'Compare saved routes' }).click();
  const closed = page.getByRole('checkbox', { name: /^Compare route: Cannon River/ });
  await expect(page.getByRole('button', {name: /^Unavailable for comparison Comal River/})).toBeDisabled();
  await expect(closed).toContainText('Take-out closed.');
  await expect(closed).toContainText(warning);
  await closed.click();
  await expect(page.getByText('1 of 3 selected')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compare 1 selected saved route' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel comparison' }).click();
  await expect(row).toBeVisible();
});

test('compact Saved distinguishes catalog holds from load failures and keeps Skip score gains neutral', async ({ page }) => {
  const generatedAt = new Date().toISOString();
  const saved = ['Skip River', 'Paddle River', 'Held River', 'Old Fork', 'Lost Brook'].map((name, i) =>
    ({ slug: 'demo-' + i, name, reach: 'Park to bridge', savedAt: generatedAt }));
  const storm = 'Storm signal is present in the next 12 hours. Air temperature is around 52°F. Peak wind looks near 12 mph. Gusts reach 25 mph. Rain risk peaks around 78%.';
  const rivers = saved.slice(0, 2).map((record, i) => ({
    ...fixture.result, generatedAt, score: i ? 80 : 49, rating: i ? 'Good' : 'No-go', winter: null,
    readiness: { status: i ? 'ready' : 'skip', reason: i ? 'Ready' : storm },
    river: { ...fixture.result.river, ...record, safetyProfile: { hazards: [] }, scoreEligibility: 'scored' },
    summary: { gaugeNow: '713 cfs', shortExplanation: 'Steady water' }, liveData: { overall: 'live', summary: 'Live' },
  }));
  await page.addInitScript(records => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify(records));
    const routes = Object.fromEntries(records.slice(0, 2).map((r, i) => [r.slug, {
      savedAt: r.savedAt, snapshot: { generatedAt: '2025-10-10T00:00:00Z', score: i ? 75 : 33, gauge: null, cautions: [] },
    }]));
    localStorage.setItem('paddletoday:saved-route-changes:v1', JSON.stringify({ version: 1, routes }));
  }, saved);
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => fulfill(route, { json: { generatedAt, rivers,
    unlistedRoutes: [{ slug: 'demo-2', status: 'review' }, { slug: 'demo-3', status: 'retired', riverId: 'fork' }],
  } }));
  await page.goto('/saved');
  await expect(page.getByRole('button', { name: 'Search saved routes' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Search saved routes' })).toHaveCount(0);
  const skip = page.getByRole('button', { name: /^Open route: Skip River/ });
  await expect(skip).toContainText('Storm risk in the next 12 hours');
  await expect(skip).toContainText('gusts to 25 mph');
  await expect(skip).toContainText('78% rain chance');
  const neutral = page.getByText('Score +16', { exact: true });
  await expect(neutral).toBeVisible();
  const color = await neutral.evaluate(el => getComputedStyle(el).backgroundColor);
  expect(await page.getByText('Score +5', { exact: true }).evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe(color);
  await expect(page.getByText(/Access under review/)).toBeVisible();
  await expect(page.getByText(/Route retired/)).toBeVisible();
  await expect(page.getByText(/Pull down to retry/)).toHaveCount(1);
  await page.getByRole('button', { name: 'Compare saved routes' }).click();
  await expect(page.getByRole('button', { name: /^Unavailable for comparison/ })).toHaveCount(3);
  await expect(page.getByRole('checkbox', { name: /^Compare route/ })).toHaveCount(2);
});
