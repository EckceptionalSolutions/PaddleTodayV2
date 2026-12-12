import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';

for (const outcome of ['success', 'failure', 'leave']) {
  test(`Home location setup handles ${outcome}`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 145, longitude: -93, label: 'Corrupt saved location', source: 'search' }));
      const state = window as unknown as { locationCalls: number; finishLocation: (ok: boolean) => void };
      state.locationCalls = 0;
      Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: async () => ({ state: 'granted' }) });
      Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { configurable: true, value: (success: PositionCallback, failure: PositionErrorCallback) => {
        state.locationCalls += 1;
        state.finishLocation = (ok) => ok ? success({
          coords: { latitude: 45.08, longitude: -93.2, accuracy: 20, altitude: null, altitudeAccuracy: null, heading: null, speed: null },
          timestamp: Date.now(),
        } as GeolocationPosition) : failure({ code: 2, message: 'QA unavailable' } as GeolocationPositionError);
      } });
    });
    await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
    const fulfillMobile = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/{summary,explore}.json**', (route) => fulfillMobile(route, { json: { rivers: [] } }));
    await page.goto('/');
    const finding = page.getByRole('button', { name: 'Use my location', exact: true });
    await finding.click();
    await expect(finding).toBeDisabled();
    await expect(finding).toHaveAttribute('aria-busy', 'true');
    await expect(page).toHaveURL(/\/$/);
    await finding.dispatchEvent('click');
    await expect.poll(() => page.evaluate(() => (window as unknown as { locationCalls: number }).locationCalls)).toBe(1);
    if (outcome === 'leave') await page.getByRole('tab', { name: 'More', exact: true }).click();
    await page.evaluate((ok) => (window as unknown as { finishLocation: (ok: boolean) => void }).finishLocation(ok), outcome !== 'failure');
    if (outcome === 'success') {
      await page.getByRole('button', { name: 'Find a different trip' }).click();
      await page.getByRole('button', { name: 'Best nearby', exact: true }).click();
      await expect(page).toHaveURL(/\/explore\?.*intent=best-nearby/);
    } else if (outcome === 'failure') {
      await expect(page.getByText(/Choose a city or ZIP instead/)).toBeVisible();
      await expect(finding).toBeEnabled();
      await expect(page).toHaveURL(/\/$/);
    } else {
      await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location') || 'null')?.latitude)).toBe(45.08);
      await expect(page).toHaveURL(/\/more$/);
    }
  });
}
