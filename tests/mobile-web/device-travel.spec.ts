import { test, expect } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';

test('an old device fix refreshes once on launch and both screens follow the new area', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({
      latitude: 44.9778, longitude: -93.265, label: 'Minneapolis', source: 'device',
    }));
    const state = window as unknown as { gpsCalls: number };
    state.gpsCalls = 0;
    Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: async () => ({ state: 'granted' }) });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { configurable: true, value: (success: PositionCallback) => {
      state.gpsCalls++;
      success({ coords: { latitude: 41.9779, longitude: -91.6656, accuracy: 50 }, timestamp: Date.now() } as GeolocationPosition);
    } });
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page);
  const requests: string[] = [];
  await page.route('**/api/mobile/{summary,explore}.json**', route => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('latitude') === '41.9779' && params.get('longitude') === '-91.6656') requests.push(params.get('radiusMiles')!);
    return fulfill(route, { json: { generatedAt: new Date().toISOString(), rivers: [] } });
  });
  await page.goto('/');
  await expect.poll(() => requests).toContain('100');
  await page.getByRole('tab', { name: 'Explore', exact: true }).click();
  await expect.poll(() => requests).toContain('300');
  expect(await page.evaluate(() => (window as unknown as { gpsCalls: number }).gpsCalls)).toBe(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location')!))).toMatchObject({
    latitude: 41.9779, source: 'device', fixedAt: expect.any(Number),
  });
});

test('a stale fix refreshes on resume while an in-flight reading is shared', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({
      latitude: 44.9778, longitude: -93.265, label: 'Minneapolis', source: 'device', fixedAt: Date.now(),
    }));
    const state = window as unknown as { gpsCalls: number; deliverReading: () => void };
    state.gpsCalls = 0;
    Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: async () => ({ state: 'granted' }) });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { configurable: true, value: (success: PositionCallback) => {
      state.gpsCalls++;
      state.deliverReading = () => success({
        coords: { latitude: 41.9779, longitude: -91.6656, accuracy: 1400 }, timestamp: Date.now(),
      } as GeolocationPosition);
    } });
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/explore.json**', route => fulfill(route, { json: { generatedAt: new Date().toISOString(), rivers: [] } }));
  await page.goto('/explore');
  await expect(page.getByRole('button', { name: /Minneapolis · Device/ })).toBeVisible();
  const calls = () => page.evaluate(() => (window as unknown as { gpsCalls: number }).gpsCalls);
  expect(await calls()).toBe(0);
  await page.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 16 * 60_000;
    for (const value of ['hidden', 'visible', 'hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }
  });
  await expect(page.getByRole('button', { name: 'Finding location' })).toBeDisabled();
  await expect.poll(calls).toBe(1);
  await page.evaluate(() => (window as unknown as { deliverReading: () => void }).deliverReading());
  await expect(page.getByRole('button', { name: /Current location · Approximate/ })).toBeVisible();
  expect(await calls()).toBe(1);
});
