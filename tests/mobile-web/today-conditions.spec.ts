import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { desktopBoardFixture } from '../visual/desktop-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };
import { test, expect } from '@playwright/test';

test('Today separates nearby routes from a chosen city after GPS is denied', async ({ page }) => {
  const discoveryRequests: URL[] = [];
  page.on('request', req => {
    const url = new URL(req.url());
    if (/\/api\/mobile\/(summary|catalog)\.json$/.test(url.pathname)) discoveryRequests.push(url);
  });
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    (window as any).__locationPermissionCalls = 0;
    Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: () => {
      (window as any).__locationPermissionCalls++;
      return new Promise(resolve => { (window as any).__denyLocation = () => resolve({ state: 'denied' }); });
    } });
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  const board = desktopBoardFixture('fresh', new Date());
  const second = structuredClone(board.rivers[0]);
  second.river = { ...second.river, name: 'Second river', slug: 'second-river', riverId: 'second-river' };
  board.rivers.push(second);
  board.riverCount = board.rivers.length;
  await page.route('**/api/mobile/summary.json**', route => fulfillMobile(route, { json: board }));
  await page.route('https://geocoding-api.open-meteo.com/**', route => route.fulfill({ json: { results: [
    { latitude: 45.1, longitude: -93.2, name: 'Circle Pines', admin1: 'Minnesota' },
  ] } }));
  await page.goto('/');
  const gps = page.getByRole('button', { name: 'Use my location', exact: true });
  await gps.press('Enter');
  await expect(gps).toHaveAttribute('aria-busy', 'true');
  await gps.dispatchEvent('click');
  expect(await page.evaluate(() => (window as any).__locationPermissionCalls)).toBe(1);
  await page.evaluate(() => (window as any).__denyLocation());
  await expect(page.getByText(/Location access is off/)).toBeVisible();
  expect(discoveryRequests).toHaveLength(0);
  await page.getByRole('button', { name: 'Choose a city or ZIP', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'City, state, or ZIP code', exact: true }).fill('Circle Pines');
  await dialog.getByRole('button', { name: 'Use this location', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Best Today' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^View conditions for Rice Creek.*Best Today/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^View conditions for Second river/ }).getByText('Closest')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Next river' })).toHaveCount(0);
});

test('Today explains a winter Watch before opt-in and keeps its warning after opt-in', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const board = desktopBoardFixture('cautious', new Date());
  const row = board.rivers[0];
  row.winter = { code: 'water', reason: 'Cold-water exposure at 54°F. A capsize can cause cold shock.',
    cap: 74, exclude: true, allowColdWaterTrip: true };
  const secondRiver = structuredClone(row);
  secondRiver.river = { ...row.river, name: 'Rum River', riverId: 'rum-river', slug: 'rum-river' };
  secondRiver.score--;
  board.rivers.push(secondRiver);
  board.riverCount = 2;
  await page.addInitScript(({ latitude, longitude }) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude, longitude, label: 'Minneapolis, MN', source: 'search' }));
  }, row.river);
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => fulfillMobile(route, { json: board }));
  await page.route('**/gallery/**', route => route.fulfill({ path: route.request().url().includes('rum-river')
    ? 'public/gallery/river-groups/rum-river/rum-river-princeton.webp' : 'public/gallery/rice-creek-peltier-to-long-lake/rice-creek-1.jpg' }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const summaryTitle = page.getByRole('heading', { name: 'No recommended trips nearby today' });
  await expect(summaryTitle).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Rivers to watch')).toBeInViewport();
  await expect(page.getByText(/No Paddle calls|Best Today|More trips today/)).toHaveCount(0);
  await expect(page.getByText(/Cold water is a concern/)).toBeVisible();
  const option = page.getByRole('checkbox', { name: 'Include cold-water trips' });
  const hero = page.getByRole('button', { name: /^View conditions for Rice Creek/ });
  await expect(option).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Search for a river or route' })).toBeInViewport({ ratio: 1 });
  await expect(hero.getByText(row.winter.reason)).toBeInViewport({ ratio: 1 });
  const photo = hero.locator('img').first();
  await expect(photo).toBeVisible();
  const name = hero.getByText('Rice Creek', { exact: true });
  expect((await photo.boundingBox())!.y).toBeLessThan((await name.boundingBox())!.y);
  await expect(page.getByRole('button', { name: '2 Watch routes' })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'tmp/today-watch.png' });
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole('button', { name: 'Search for a river or route' })).toBeInViewport({ ratio: 1 });
  await expect(summaryTitle).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Check Weekend' })).toBeInViewport({ ratio: 1 });
  await expect(hero.getByText('Rice Creek', { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(hero.getByText('Conditions only', { exact: true })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'tmp/today-watch-320.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  const shortcuts = page.getByRole('button', { name: 'Find a different trip' });
  await shortcuts.click();
  await expect(page.getByRole('button', { name: 'Camping', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Paddle now', exact: true })).toHaveCount(0);
  await shortcuts.click();
  await expect(hero.getByText('Watch', { exact: true })).toBeVisible();
  await expect(hero).toHaveAccessibleName(/Conditions only/);
  const next = page.getByRole('button', { name: 'Next river' });
  await next.click();
  const second = page.getByRole('button', { name: /^View conditions for Rum River/ });
  await expect(second.getByText(row.winter.reason)).toBeInViewport();
  await page.getByRole('button', { name: 'Previous river' }).click();
  await expect(hero.getByText(row.winter.reason)).toBeVisible();
  await expect(page.getByRole('button', { name: '2 Watch routes', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check Weekend', exact: true })).toBeVisible();
  await expect(page.getByLabel('0 Recommended routes')).toBeVisible();
  await option.click();
  await expect(option).toBeChecked();
  await expect(summaryTitle).toBeVisible();
  await expect(hero).toHaveAccessibleName(/Watch report/);
  await expect(hero.getByText(row.winter.reason)).toBeVisible();
  await next.click();
  await expect(second.getByText(row.winter.reason)).toBeInViewport();
  await option.click();
  await expect(hero).toHaveAccessibleName(/Conditions only/);
  await expect(hero).toBeInViewport();
  const now = new Date().toISOString();
  await page.clock.setFixedTime(new Date(now));
  await page.route('**/api/rivers/' + row.river.slug + '.json**', route => route.fulfill({ json: {
    ...fixture, generatedAt: now, result: {
      ...fixture.result, generatedAt: now, winterValidUntil: new Date(Date.parse(now) + 60_000).toISOString(), rating: row.rating, score: row.score, winter: row.winter,
      readiness: { status: 'verify', label: 'Verify', reason: row.winter!.reason },
      gauge: { ...fixture.result.gauge, observedAt: now }, weather: { ...fixture.result.weather, observedAt: now },
    },
  } }));
  const reason = row.winter.reason;
  for (const enabled of [false, true]) {
    if (enabled) {
      await page.goto('/');
      await option.click();
      await expect(option).toBeChecked();
    }
    await hero.click();
    await expect(page).toHaveURL(new RegExp('/river/' + row.river.slug));
    const summary = page.getByTestId('route-decision-summary');
    const heading = summary.getByRole('heading', { name: 'Why this call?', exact: true });
    const warning = summary.getByText(reason, { exact: true });
    const gauge = summary.getByText(fixture.result.checklist[0].detail, { exact: true });
    const details = summary.getByRole('button', { name: 'Show call details' });
    await expect(warning).toBeVisible();
    await expect(page.getByText(/Recommended from/)).toHaveCount(0);
    await expect(page.getByText('Watch closely', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(warning).toBeInViewport({ ratio: 1 });
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect(gauge).toHaveCount(0);
    await expect(details).toHaveAttribute('aria-expanded', 'false');
    if (!enabled) await page.screenshot({ path: 'tmp/watch-detail-390.png' });
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(warning).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('Mandatory takeout', { exact: true }).first()).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('Strainers', { exact: true }).first()).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: 'tmp/watch-detail-' + (enabled ? 'on' : 'off') + '.png' });
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect(gauge).toHaveCount(0);
    await details.press('Enter');
    await expect(gauge).toBeVisible();
    expect((await warning.boundingBox())!.y).toBeLessThan((await gauge.boundingBox())!.y);
    const explanation = fixture.result.explanation.replace('-0.02 ft over the last 24h.', 'Water levels have dropped 0.02 ft in 24 hours.');
    await expect(summary.getByText(explanation, { exact: true })).toBeVisible();
    await summary.getByRole('button', { name: 'Hide call details' }).click();
    await expect(details).toHaveAttribute('aria-expanded', 'false');
    await expect(gauge).toHaveCount(0);
    await expect(warning).toBeVisible();
  }
  await page.clock.setFixedTime(new Date(Date.parse(now) + 61_000));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByTestId('route-call').getByRole('heading', { name: 'Call unavailable' })).toBeVisible();
  await expect(page.getByTestId('route-call-score')).toHaveCount(0);
  await expect(page.getByText(/Recommended from/)).toHaveCount(0);
});

test('a current Paddle recommendation disappears as soon as the open detail expires', async ({ page }) => {
  const now = Date.now();
  const generatedAt = new Date(now).toISOString();
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/rivers/' + fixture.result.river.slug + '.json**', route => route.fulfill({ json: {
    ...fixture, generatedAt, result: {
      ...fixture.result, generatedAt, rating: 'Strong', score: 95,
      winterValidUntil: new Date(now + 60_000).toISOString(),
      readiness: { status: 'ready', label: 'Ready', reason: 'Current reading' },
      gauge: { ...fixture.result.gauge, observedAt: generatedAt },
      weather: { ...fixture.result.weather, observedAt: generatedAt },
    },
  } }));
  await page.goto('/river/' + fixture.result.river.slug + '?source=today');
  const recommendation = page.getByText('Recommended from Today', { exact: true });
  await expect(recommendation).toBeVisible();
  await expect(page.getByTestId('route-call-score')).toHaveAccessibleName('Score 95 out of 100');
  const gauge = page.getByTestId('route-decision-summary').getByText(fixture.result.checklist[0].detail, { exact: true });
  await expect(gauge).toHaveCount(0);
  await page.getByRole('button', { name: 'Show call details' }).click();
  await expect(gauge).toBeVisible();
  await page.screenshot({ path: 'tmp/paddle-detail.png' });
  await page.clock.setFixedTime(new Date(now + 61_000));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByTestId('route-call').getByRole('heading', { name: 'Call unavailable' })).toBeVisible();
  await expect(page.getByTestId('route-call-score')).toHaveCount(0);
  await expect(recommendation).toHaveCount(0);
  await expect(gauge).toHaveCount(0);
});
