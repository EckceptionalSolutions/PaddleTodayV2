import { test, expect } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

for (const board of ['available', 'offline']) {
  test('a bookmarked segment reopens with both landings after restart with the board ' + board, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    if (board === 'available') {
      const generatedAt = new Date().toISOString();
      const summary = {
        ...fixture.result, generatedAt, score: 75, rating: 'Strong',
        river: { ...fixture.result.river, scoreEligibility: 'scored' },
        readiness: { status: 'ready', label: 'QA', reason: 'Fixture' },
        summary: { gaugeNow: 'QA', shortExplanation: 'QA fixture' }, liveData: { overall: 'live', summary: 'QA' },
      };
      const fulfill = await installMobileBoardFixtures(page, [summary]);
      await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, {
        json: { generatedAt, rivers: [summary] },
      }));
    }
    await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json*', route => route.fulfill({ json: fixture }));
    await page.goto('/river/' + fixture.result.river.slug + '?putin=baldwin-lake&takeout=lexington-avenue');
    await page.getByRole('button', { name: /^Bookmark route: Rice Creek/ }).click();
    await page.getByRole('button', { name: 'Open Saved', exact: true }).click();
    await page.getByRole('button', { name: /^Route options: Rice Creek/ }).click();
    await expect(page.getByRole('button', { name: /^Remove saved route: Rice Creek/ })).toBeEnabled();
    await page.getByRole('button', { name: 'Close route options' }).click();
    await page.reload();
    const open = board === 'available'
      ? page.getByRole('button', { name: /^Open route: Rice Creek/ })
      : page.getByRole('link', { name: /^Open Rice Creek:/ });
    await expect(open).toBeVisible();
    if (board === 'available') {
      await expect(open).toContainText('Selected segment · 3.4 mi');
      await expect(open).not.toContainText('15.2 mi');
    }
    await open.click();
    await expect(page).toHaveURL(/putin=baldwin-lake&takeout=lexington-avenue/);
    await expect(page.getByTestId('route-facts').getByText('3.4 mi', { exact: true })).toBeInViewport();
    await expect(page.getByTestId('route-facts').getByText('1h 7m–1h 34m', { exact: true })).toBeInViewport();
    await expect(page.getByText('Selected segment · Score covers the full route')).toBeVisible();
    await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
    await expect(page.getByRole('button', { name: 'Select Put-in, currently Baldwin Lake carry-in' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Select Take-out, currently Lexington Avenue access' })).toBeVisible();
  });
}

test('a retired bookmarked landing requires review instead of opening the full trip', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify([{
      slug: 'rice-creek-peltier-to-long-lake', name: 'Rice Creek', reach: 'Peltier to Long Lake',
      savedAt: '2026-09-06T12:00:00Z', landings: { putin: 'retired-launch', takeout: 'lexington-avenue' },
    }]));
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json*', route => route.fulfill({ json: fixture }));
  await page.goto('/saved');
  await page.getByRole('link', { name: /^Open Rice Creek:/ }).click();
  await expect(page.getByRole('button', { name: 'Review published access' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await expect(page.getByRole('button', { name: 'Share route', exact: true })).toHaveCount(0);
});

for (const kind of ['slug', 'coordinate']) {
  test(`first-time guests keep both shared landings through welcome with ${kind} IDs`, async ({ page }) => {
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    const detail = structuredClone(fixture);
    const point = detail.result.river.accessPoints.find(item => item.id === 'baldwin-lake')!;
    if (kind === 'coordinate') point.id = `${point.name}:${point.latitude}:${point.longitude}`;
    const pair = new URLSearchParams({ putin: point.id, takeout: 'lexington-avenue' }).toString();
    const path = '/river/' + fixture.result.river.slug;
    await page.route(`**/api/rivers/${fixture.result.river.slug}.json*`, route => route.fulfill({ json: detail }));
    await page.goto(path + '?' + pair + '&token=discard-me');
    const proceed = page.getByRole('button', { name: 'Explore PaddleToday', exact: true });
    await expect(proceed).toBeVisible();
    expect(page.url()).not.toContain('discard-me');
    expect(await page.evaluate(() => localStorage.getItem('paddletoday:pending-launch-target:v1')))
      .toBe(path + '?' + pair);
    await proceed.click();
    await expect(page.getByTestId('route-facts').getByText('3.4 mi', { exact: true })).toBeInViewport();
    await expect(page.getByTestId('route-facts').getByText('1h 7m–1h 34m', { exact: true })).toBeInViewport();
    await expect(page.getByText('Selected segment · Score covers the full route')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Baldwin Lake carry-in to Lexington Avenue access', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
    await expect(page.getByRole('button', { name: /^Select Put-in, currently / }))
      .toHaveAccessibleName('Select Put-in, currently Baldwin Lake carry-in');
    await expect(page.getByRole('button', { name: /^Select Take-out, currently / }))
      .toHaveAccessibleName('Select Take-out, currently Lexington Avenue access');
    expect(page.url()).not.toContain('discard-me');
  });
}

test('an incomplete shared route still needs landing review after welcome', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route(`**/api/rivers/${fixture.result.river.slug}.json*`, route => route.fulfill({ json: fixture }));
  await page.goto('/river/' + fixture.result.river.slug + '?putin=baldwin-lake');
  await page.getByRole('button', { name: 'Explore PaddleToday', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Review published access' }).first()).toBeVisible();
  await expect(page.getByText(/^Selected segment ·/)).toHaveCount(0);
});

test('a linked full route keeps its original estimates', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json*', route => route.fulfill({ json: fixture }));
  await page.goto('/river/' + fixture.result.river.slug + '?putin=peltier-lake&takeout=long-lake');
  const facts = page.getByTestId('route-facts');
  await expect(facts.getByText('15.2 mi', { exact: true })).toBeVisible();
  await expect(facts.getByText('5h–7h', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Selected segment ·/)).toHaveCount(0);
});

test('a segment without a bounded estimate never borrows the full trip time', async ({ page }) => {
  const detail = structuredClone(fixture);
  detail.result.river.estimatedPaddleTime = '5+ hours';
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json*', route => route.fulfill({ json: detail }));
  await page.goto('/river/' + fixture.result.river.slug + '?putin=baldwin-lake&takeout=lexington-avenue');
  await expect(page.getByTestId('route-facts').getByText('Segment time')).toBeVisible();
  await expect(page.getByTestId('route-facts')).toContainText('Time unknown');
  await expect(page.getByTestId('route-facts')).toContainText('3.4 mi');
});

for (const outcome of ['cancel', 'unavailable']) {
  test(`route sharing handles ${outcome} and blocks duplicate actions`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      const state = window as unknown as { shareCalls: number; finishShare: (cancel: boolean) => void };
      state.shareCalls = 0;
      Object.defineProperty(navigator, 'share', { configurable: true, value: () => {
        state.shareCalls += 1;
        return new Promise((_resolve, reject) => {
          state.finishShare = (cancel) => reject(cancel ? new DOMException('Cancelled', 'AbortError') : new Error('QA unavailable'));
        });
      } });
    });
    await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
    await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: fixture }));
    await page.goto('/river/rice-creek-peltier-to-long-lake');
    await page.getByRole('button', { name: 'More route actions' }).click();
    const share = page.getByRole('button', { name: 'Share route', exact: true });
    await share.click();
    await expect(share).toBeDisabled();
    await expect(share).toHaveAttribute('aria-busy', 'true');
    await share.dispatchEvent('click');
    expect(await page.evaluate(() => (window as unknown as { shareCalls: number }).shareCalls)).toBe(1);
    await page.evaluate((cancel) => (window as unknown as { finishShare: (cancel: boolean) => void }).finishShare(cancel), outcome === 'cancel');
    await expect(share).toBeEnabled();
    const copy = page.getByRole('textbox', { name: 'Route summary to copy', exact: true });
    if (outcome === 'cancel') {
      await expect(page.getByText('Sharing cancelled.', { exact: true })).toBeVisible();
      await expect(copy).toBeHidden();
    } else {
      await expect(copy).toBeVisible();
      await expect(copy).toBeFocused();
      await expect(copy).toHaveAttribute('readonly', '');
      await expect(copy).toHaveValue(/Rice Creek/);
      await expect(copy).toHaveValue(/paddletoday.com\/rivers\/rice-creek-peltier-to-long-lake/);
    }
    await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} }));
    await share.click();
    await expect(page.getByText('Route summary ready to share.', { exact: true })).toBeVisible();
    await expect(copy).toBeHidden();
  });
}

test('changing the segment invalidates an old share result and the next copy uses the new access point', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    Object.defineProperty(navigator, 'share', { configurable: true, value: () => new Promise((_resolve, reject) => {
      (window as unknown as { rejectOldShare: () => void }).rejectOldShare = () => reject(new Error('QA old share failure'));
    }) });
  });
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: fixture }));
  await page.goto('/river/rice-creek-peltier-to-long-lake');
  await page.getByRole('button', { name: 'More route actions' }).click();
  const share = page.getByRole('button', { name: 'Share route', exact: true });
  await share.click();
  await expect(share).toBeDisabled();
  await page.getByRole('button', { name: 'Close route actions' }).click();
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  await page.getByRole('button', { name: /^Select Put-in, currently / }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Put-in: Baldwin Lake carry-in', exact: true }).click();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await expect(share).toBeEnabled();
  await page.evaluate(() => {
    (window as unknown as { rejectOldShare: () => void }).rejectOldShare();
    Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new Error('QA unavailable'); } });
  });
  const copy = page.getByRole('textbox', { name: 'Route summary to copy', exact: true });
  await expect(copy).toBeHidden();
  await expect(page.getByText('Sharing is unavailable. You can copy the route summary below.', { exact: true })).toBeHidden();
  await share.click();
  await expect(copy).toBeVisible();
  await expect(copy).toHaveValue(/Baldwin Lake carry-in/);
  await expect(copy).toHaveValue(/Selected segment · 9\.5 mi · 3h 8m–4h 23m/);
  await expect(copy).toHaveValue(/Full route · Peltier Lake to Long Lake · Easy difficulty/);
  await expect(copy).not.toHaveValue(/15\.2 mi|5h–7h/);
  await expect(copy).toHaveValue(/putin=baldwin-lake/);
  const lines = (await copy.inputValue()).split('\n');
  const appLink = new URL(lines.find(line => line.startsWith('Open in app: '))!.slice('Open in app: '.length));
  const webLink = new URL(lines.find(line => line.startsWith('Web link: '))!.slice('Web link: '.length));
  expect(appLink.searchParams.get('putin')).toBe('baldwin-lake');
  expect(appLink.searchParams.get('takeout')).toBeTruthy();
  expect(appLink.protocol).toBe('https:');
  expect(appLink.pathname).toBe(webLink.pathname);
  expect(appLink.searchParams.get('openApp')).toBe('1');
  appLink.searchParams.delete('openApp');
  expect(appLink.search).toBe(webLink.search);
});
