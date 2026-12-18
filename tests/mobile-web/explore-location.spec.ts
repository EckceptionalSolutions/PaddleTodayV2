import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('Explore focuses a saved planning city without replacing it with GPS', async ({ page }) => {
  const location = { latitude: 46.78, longitude: -92.1, label: 'Duluth', source: 'search' };
  await page.addInitScript((location) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify(location));
    (window as unknown as { gpsCalls: number }).gpsCalls = 0;
    Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: async () => ({ state: 'granted' }) });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { configurable: true, value: (success: PositionCallback) => {
      success({ coords: { latitude: 41.97, longitude: -91.66, accuracy: 10 }, timestamp: Date.now() } as GeolocationPosition);
      (window as unknown as { gpsCalls: number }).gpsCalls += 1;
    } });
  }, location);
  const generatedAt = new Date().toISOString();
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { generatedAt, rivers: [{
    ...fixture.result, generatedAt, readiness: { status: 'ready', label: 'Ready', reason: 'QA fixture' },
    summary: { shortExplanation: 'QA fixture', gaugeNow: 'QA reading' },
    liveData: { overall: 'live', summary: 'Fixture', gaugeState: 'live', weatherState: 'live' },
  }] } }));
  await page.goto('/explore');
  const controls = page.getByRole('button', { name: 'Change planning location, Duluth' });
  await expect(controls).toHaveText(/Duluth/);
  await controls.press('Space');
  await expect(page.getByText('Set your planning location')).toBeVisible();
  await page.getByRole('button', { name: 'Close location search' }).click();
  await expect(page.getByRole('button', { name: 'Show all rivers' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { gpsCalls: number }).gpsCalls)).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location')!))).toEqual(location);
  const locate = page.getByRole('button', { name: 'Locate me', exact: true });
  // A real pointer must reach both controls, even in the narrow layout.
  const showAll = page.getByRole('button', { name: 'Show all rivers' });
  await showAll.click();
  const allBox = (await showAll.boundingBox())!;
  const locateBox = (await locate.boundingBox())!;
  expect(allBox.y + allBox.height).toBeLessThanOrEqual(locateBox.y);
  await locate.click();
  await expect(page.getByRole('button', { name: 'Plan from here' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location')!))).toEqual(location);
  const marker = page.getByTestId('projected-map-origin');
  await expect(marker).toBeInViewport({ ratio: 1 });
  await expect.poll(async () => {
    const box = await marker.boundingBox();
    return box && Math.round(box.x + box.width / 2);
  }).toBe(Math.round(page.viewportSize()!.width / 2));
  await page.getByRole('button', { name: 'Plan from here' }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location')!).latitude)).toBe(41.97);
});

test('Explore has one location prompt with pending and failed retry states', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    const state = window as unknown as { gpsCalls: number; failGps: () => void };
    state.gpsCalls = 0;
    Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: async () => ({ state: 'granted' }) });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { configurable: true, value: (_success: PositionCallback, failure: PositionErrorCallback) => {
      state.gpsCalls += 1;
      state.failGps = () => failure({ code: 2, message: 'QA unavailable' } as GeolocationPositionError);
    } });
  });
  const generatedAt = new Date().toISOString();
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { generatedAt, rivers: [{
    ...fixture.result, generatedAt, readiness: { status: 'ready', label: 'Ready', reason: 'QA fixture' },
    summary: { shortExplanation: 'QA fixture', gaugeNow: 'QA reading' },
    liveData: { overall: 'live', summary: 'Fixture', gaugeState: 'live', weatherState: 'live' },
  }] } }));
  await page.goto('/explore');
  await expect(page.getByRole('button', { name: /^Focus (nearest rivers|rivers near)/ })).toHaveCount(0);
  const focus = page.getByRole('button', { name: 'Locate me', exact: true });
  await focus.press('Space');
  const finding = page.getByRole('button', { name: 'Finding location', exact: true });
  await expect(finding).toBeDisabled();
  await expect(finding).toHaveAttribute('aria-busy', 'true');
  await finding.dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => (window as unknown as { gpsCalls: number }).gpsCalls)).toBe(1);
  await page.evaluate(() => (window as unknown as { failGps: () => void }).failGps());
  await expect(page.getByText('Location unavailable · Retry', { exact: true })).toBeVisible();
  const retry = page.getByRole('button', { name: 'Location unavailable · Retry', exact: true });
  await expect(retry).toBeEnabled();
  await retry.press('Space');
  await expect.poll(() => page.evaluate(() => (window as unknown as { gpsCalls: number }).gpsCalls)).toBe(2);
  await page.evaluate(() => (window as unknown as { failGps: () => void }).failGps());
});
