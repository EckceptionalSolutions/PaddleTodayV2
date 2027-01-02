import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

function weekendRoute(name: string, rating: 'Good' | 'Fair' | 'No-go', camping = false) {
  return {
    river: {
      ...fixture.result.river, difficulty: 'easy', name, slug: name.toLowerCase().replaceAll(' ', '-'),
      logistics: { campingClassification: camping ? 'nearby_basecamp' : 'unknown' },
    },
    current: { score: 70, rating, gaugeBandLabel: 'QA fixture' },
    weekend: {
      label: 'Weekend', score: rating === 'Good' ? 80 : rating === 'Fair' ? 55 : 20,
      rating, confidence: 'High', explanation: 'QA fixture.', summary: 'QA fixture.', signalLine: '',
    },
    liveData: { overall: 'stale', summary: 'QA fixture; check current conditions.' },
    generatedAt: new Date().toISOString(),
  };
}

for (const located of [false, true]) {
  test(`Weekend categories retain top camping and Watch routes ${located ? 'with' : 'without'} a location`, async ({ page }) => {
    await page.addInitScript(({ located, river }) => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      if (located) localStorage.setItem('paddletoday:user-location', JSON.stringify({
        latitude: river.latitude, longitude: river.longitude, label: 'QA location', source: 'search',
      }));
    }, { located, river: fixture.result.river });
    const fulfillMobile = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/weekend.json**', route => fulfillMobile(route, { json: {
      rivers: [weekendRoute('Camping Pick', 'Good', true), weekendRoute('Watch Pick', 'Fair'), weekendRoute('Skip Pick', 'No-go')],
    } }));
    await page.goto('/weekend');
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const campingRoute = page.getByRole('button', { name: /^Camping Pick,.*?, score 80$/ });
    const watchRoute = page.getByRole('button', { name: /^Watch Pick,.*?, score 55$/ });
    await expect(campingRoute).toHaveCount(1);
    await expect(watchRoute).toHaveCount(1);
    await expect(page.getByRole('tab', { name: 'All, 3 routes', exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Camping, 1 routes', exact: true }).press('Space');
    await expect(campingRoute).toBeVisible();
    await expect(watchRoute).toHaveCount(0);
    await expect(campingRoute.getByText(/Easy · Camp nearby/)).toBeVisible();
    await page.getByRole('tab', { name: 'Watch, 1 routes', exact: true }).press('Space');
    await expect(watchRoute).toBeVisible();
    await expect(campingRoute).toHaveCount(0);
    await page.getByRole('tab', { name: 'All, 3 routes', exact: true }).press('Space');
    await expect(campingRoute).toHaveCount(1);
    await expect(watchRoute).toHaveCount(1);
    await page.getByRole('tab', { name: 'All, 3 routes', exact: true }).press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Day trips, 1 routes', exact: true })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Day trips, 1 routes', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(watchRoute).toHaveCount(0);
  });
}

test('Watch filter counts nearby routes when no Paddle options exist', async ({ page }) => {
  await page.addInitScript((river) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({
      latitude: river.latitude, longitude: river.longitude, label: 'QA location', source: 'search',
    }));
  }, fixture.result.river);
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/weekend.json**', route => fulfillMobile(route, { json: { rivers: [weekendRoute('Watch Pick', 'Fair')] } }));
  await page.goto('/weekend');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('tab', { name: 'Watch, 1 routes', exact: true }).press('Space');
  await expect(page.getByRole('button', { name: /^Watch Pick,.*?, score 55$/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'All, 1 routes', exact: true })).toBeVisible();
  await expect(page.getByText('No weekend routes are in the maybe range right now.', { exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Camping, 0 routes', exact: true }).press('Space');
  await expect(page.getByText('No camping-friendly routes', { exact: true })).toBeVisible();
  await expect(page.getByText('No routes match this weekend category within your range. Choose All or increase the range above.', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'All, 1 routes', exact: true }).press('Space');
  await expect(page.getByText('No camping-friendly routes', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Watch Pick,.*?, score 55$/ })).toBeVisible();
});

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test('Weekend shows the first call before filters at ' + size.width, async ({ page }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const route = weekendRoute('Rice Creek', 'Good');
    route.weekend.confidence = 'Medium';
    route.weekend.explanation = 'Winds could change before the weekend.';
    await page.addInitScript(({ latitude, longitude }) => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude, longitude, label: 'Minneapolis, MN', source: 'search' }));
    }, route.river);
    const fulfill = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/weekend.json**', request => fulfill(request, { json: {
      generatedAt: route.generatedAt, label: 'Weekend (Dec 12–Dec 13)', rivers: [route],
    } }));
    await page.goto('/weekend');
    const card = page.getByRole('button', { name: /^Rice Creek,.*score 80$/ });
    await expect(card.getByText('Rice Creek', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(card.getByText(route.river.reach, { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(card.getByText('Paddle', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(card.getByLabel('Score 80 out of 100')).toBeInViewport({ ratio: 1 });
    await expect(card.getByText('Weekend estimate')).toHaveCount(0);
    await expect(card.getByText('View weekend outlook')).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('Top weekend pick', { exact: true })).toBeVisible();
    await expect(card.getByText('Recheck before driving', { exact: true })).toBeVisible();
    await expect(page.getByText('Dec 12–Dec 13')).toBeVisible();
    await expect(page.getByRole('radiogroup')).toHaveCount(0);
    await page.screenshot({ path: 'tmp/weekend-shortlist-' + size.width + '.png' });
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.getByRole('radio', { name: 'Weekend range 100 mi', exact: true }).click();
    await page.getByRole('tab', { name: 'Camping, 0 routes' }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.getByText('100 mi', { exact: true })).toBeVisible();
    await expect(page.getByText('0 camping', { exact: true })).toBeVisible();
    await expect(page.getByText('No camping-friendly routes', { exact: true })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Reset weekend filters' }).click();
    await expect(page.getByText('300 mi', { exact: true })).toBeVisible();
    await expect(page.getByText('1 route', { exact: true })).toBeVisible();
    await expect(card).toBeVisible();
  });
}

test('Weekend keeps scrolling forecasts below the status bar', async ({ page }) => {
  const top = 47;
  await page.setViewportSize({ width: 390, height: 844 });
  const device = await page.context().newCDPSession(page);
  await device.send('Emulation.setSafeAreaInsetsOverride', { insets: { top } });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const rivers = [weekendRoute('First Creek', 'Good'), weekendRoute('Second Creek', 'Fair'), weekendRoute('Last Creek', 'No-go')];
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/weekend.json**', route => fulfill(route, { json: { generatedAt: rivers[0].generatedAt, rivers } }));
  await page.goto('/weekend');
  const title = page.getByRole('heading', { name: 'Plan the weekend' });
  await expect(title).toBeInViewport();
  await expect.poll(async () => (await title.boundingBox())!.y).toBeGreaterThanOrEqual(top);

  const first = page.getByRole('button', { name: /^First Creek,/ });
  await expect(first).toBeInViewport();
  // Stop with the first card straddling the top edge of the list.
  await page.mouse.move(180, 350);
  await page.mouse.wheel(0, Math.round((await first.boundingBox())!.y) + 60);
  await expect(title).not.toBeInViewport();
  await expect(first).toBeInViewport();
  const hitsCard = (y: number) => first.evaluate((card, y) => card.contains(document.elementFromPoint(180, y)), y);
  expect(await hitsCard(top + 5)).toBe(true);
  expect(await hitsCard(top - 5)).toBe(false);
  await page.mouse.wheel(0, -1200);
  await expect(title).toBeInViewport({ ratio: 1 });
});

test('Weekend mounts a window of a long shortlist and can scroll through all categories', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const rivers = Array.from({ length: 15 }, (_, index) => {
    const row = weekendRoute('River ' + index, index < 10 ? 'Fair' : 'No-go');
    row.river.riverId = row.river.slug;
    return row;
  });
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/weekend.json**', route => fulfillMobile(route, { json: { generatedAt: rivers[0].generatedAt, rivers } }));
  await page.goto('/weekend');
  await expect(page.getByText('15 routes', { exact: true })).toBeVisible();
  const cards = page.getByRole('button', { name: /^River \d+,.*score/ });
  await expect(cards.first()).toBeInViewport();
  expect(await cards.count()).toBeLessThan(15);
  await page.screenshot({ path: 'tmp/weekend-window.png' });
  const footer = page.getByRole('button', { name: 'Browse all routes in Explore' });
  await expect(footer).toHaveCount(0);
  await page.mouse.move(160, 300);
  const last = page.getByRole('button', { name: /^River 14,.*score 20$/ });
  await expect(async () => {
    await page.mouse.wheel(0, 820);
    await expect(last).toBeInViewport({ timeout: 350 });
    await expect(footer).toBeInViewport({ timeout: 350 });
  }).toPass({ timeout: 12000, intervals: [100] });
  await expect(last).toBeInViewport();
  await page.mouse.wheel(0, -20000);
  await expect(page.getByText('Plan the weekend')).toBeInViewport();
});

test('Weekend photo failures keep the next card in place', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const rivers = [weekendRoute('Rice Creek', 'Good'), weekendRoute('Second Creek', 'Fair')];
  rivers[0].river.slug = fixture.result.river.slug;
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/weekend.json**', route => fulfill(route, { json: { generatedAt: rivers[0].generatedAt, rivers } }));
  let fail!: () => void;
  const pending = new Promise<void>(resolve => { fail = resolve; });
  await page.route('**/gallery/**', async route => {
    await pending;
    await route.abort();
  });
  await page.goto('/weekend', { waitUntil: 'domcontentloaded' });
  const first = page.getByRole('button', { name: /^Rice Creek,.*score/ });
  const second = page.getByRole('button', { name: /^Second Creek,.*score/ });
  await expect(second).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const before = await second.boundingBox();
  await expect(first.getByText('Illustrative photo')).toHaveCount(0);
  fail();
  await expect(first.getByText('Illustrative photo')).toBeVisible();
  await expect.poll(() => first.locator('img').evaluateAll(images => images.some(image =>
    image.src.includes('welcome-river') && image.complete && image.naturalWidth > 0))).toBe(true);
  expect((await second.boundingBox())!.y).toBeCloseTo(before!.y, 0);
});

test('a steady Skip keeps the negative call, forecast reason and separate bookmark', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const river = weekendRoute('High Water Creek', 'No-go');
  river.weekend.explanation = 'The river is above its preferred range.';
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/weekend.json**', route => fulfill(route, { json: {
    generatedAt: river.generatedAt, label: 'Weekend (Dec 12–Dec 13)', rivers: [river],
  } }));
  await page.goto('/weekend');
  const card = page.getByRole('button', { name: /^High Water Creek,.*score 20$/ });
  await expect(card.getByText('Skip', { exact: true })).toBeVisible();
  await expect(card.getByText('Looks steady')).toHaveCount(0);
  await expect(card.getByText(river.weekend.explanation)).toBeVisible();
  await page.getByRole('button', { name: /^Bookmark route: High Water Creek/ }).click();
  await expect(page.getByRole('button', { name: /^Remove saved route: High Water Creek/ })).toBeVisible();
  await expect(page).toHaveURL('/weekend');
});

for (const entry of ['card', 'map'] as const) {
  test('opening a Weekend ' + entry + ' keeps the selected forecast first and preserves the shortlist on Back', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    const generatedAt = new Date().toISOString();
    const row = weekendRoute('Rice Creek', 'Good', true);
    row.river.slug = fixture.result.river.slug;
    const label = 'Weekend (Jan 2–Jan 3)';
    if (entry === 'map') row.weekend.label = label;
    const fulfill = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/weekend.json**', request => fulfill(request, { json: {
      generatedAt, label: entry === 'map' ? 'Weekend' : label, rivers: [row],
    } }));
    const outlooks = fixture.result.outlooks.map(item => item.id === 'weekend'
      ? { ...item, label: 'Weekend (Jan 2-Jan 3)', score: 80, rating: 'Good', scoreRange: { min: 74, max: 86 } } : item);
    await page.route('**/api/rivers/' + row.river.slug + '.json', request => request.fulfill({ json: {
      ...fixture, generatedAt, result: { ...fixture.result, generatedAt, outlooks },
    } }));
    await page.goto('/weekend');
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.getByRole('tab', { name: 'Camping, 1 routes', exact: true }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    if (entry === 'map') await page.getByRole('button', { name: 'Map', exact: true }).click();
    const target = page.getByRole('button', { name: entry === 'map' ? /^Rice Creek,.*weekend score 80$/ : /^Rice Creek,.*score 80$/ });
    await target.click();
    if (entry === 'map') {
      await expect(page.getByText('Route 1 of 1')).toBeVisible();
      await page.getByRole('button', { name: /^Rice Creek,.*weekend estimate, score 80$/ }).click();
    }
    await expect(page.getByRole('button', { name: 'Show Outlook section' })).toHaveAttribute('aria-pressed', 'true');
    expect(new URL(page.url()).searchParams.get('weekendLabel')).toBe(label);
    const dates = page.getByRole('heading', { name: /^(Tomorrow|Weekend [(])/ });
    await expect(dates.first()).toHaveText('Weekend (Jan 2-Jan 3)');
    await expect(dates.last()).toHaveText('Tomorrow');
    await expect(page.getByText('74–86', { exact: true })).toBeVisible();
    await expect(page.getByText(/The weekend you selected is no longer available/)).toHaveCount(0);
    await page.getByRole('link', { name: 'Go back' }).click();
    await expect(page.getByText('1 camping', { exact: true })).toBeVisible();
    await expect(target).toBeVisible();
  });
}

test('Weekend explains the shorter trip when the next pick scores slightly higher', async ({ page }) => {
  const first = weekendRoute('Near Creek', 'Good');
  const second = weekendRoute('Far Creek', 'Good');
  first.weekend.score = 79;
  second.river.latitude += 1;
  second.river.estimatedPaddleTime = '3–4 hours, longer with stops';
  await page.addInitScript(({ latitude, longitude }) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude, longitude, label: 'Home', source: 'search' }));
  }, first.river);
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/weekend.json**', request => fulfill(request, { json: {
    generatedAt: first.generatedAt, rivers: [second, first],
  } }));
  await page.goto('/weekend');
  const card = page.getByRole('button', { name: /^Near Creek,.*score 79$/ });
  await expect(card.getByText(/Similar score, .* closer than the next pick/)).toBeVisible();
  await expect(page.getByText('3h–4h+', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Compare weekend routes' }).click();
  await expect(page.getByText(/Near Creek saves .* each way/)).toBeVisible();
});

test('Weekend compares two distinct shortlist entries and pages across the same routes on the map', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const generatedAt = new Date().toISOString();
  const rivers = [weekendRoute('Pine', 'Good'), weekendRoute('Cedar', 'Good'), weekendRoute('Willow', 'Fair')];
  Object.assign(rivers[1].weekend, { forecastStartDate: '2027-01-02', forecastEndDate: '2027-01-04', days: [
    { date: '2027-01-02', hours: 24, wind: 7, rain: 5, gust: null, storm: false },
    { date: '2027-01-03', hours: 8, wind: 14, rain: 70, gust: null, storm: true },
  ] });
  Object.assign(rivers[2].weekend, { forecastStartDate: '2027-01-02', forecastEndDate: '2027-01-04', days: [
    { date: '2027-01-02', hours: 24, wind: 10, rain: 1, gust: 20, storm: false },
    { date: '2027-01-03', hours: 24, wind: 17, rain: 29, gust: 30, storm: false },
  ] });
  rivers[0].weekend.explanation = 'Weekend: No thunderstorm signal is showing, 10% rain chance, winds up to 9 mph, gusts to 20 mph.';
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/weekend.json**', request => fulfill(request, { json: { generatedAt, rivers } }));
  await page.goto('/weekend');
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  await expect(page.getByText('Rain 10% · Wind to 9 mph · Gusts 20 mph')).toBeVisible();
  await button('Compare weekend routes').click();
  const comparison = page.getByTestId('weekend-comparison');
  await expect(comparison.getByText(/Storm risk · Sunday.*Partial forecast · Sat 24h, Sun 8h/s)).toBeVisible();
  await expect(comparison.getByText('5% rain · 7 mph wind', { exact: true })).toBeVisible();
  await expect(comparison.getByText('Storm risk · 70% rain · 14 mph wind · Partial day', { exact: true })).toBeVisible();
  for (const fact of ['Distance', 'Difficulty', 'Camping']) {
    const labels = page.getByText(fact, { exact: true });
    await expect(labels).toHaveCount(2);
    const [left, right] = await labels.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
    expect(left).toBeCloseTo(right, 0);
  }
  await button(/^Change route 2, Cedar,/).click();
  await expect(button(/^Choose Pine,/)).toHaveCount(0);
  await button(/^Choose Willow,/).click();
  await expect(button(/^Open weekend outlook for Willow,/)).toBeVisible();
  await expect(comparison.getByText('Sat · less wind and lower rain chance')).toBeVisible();
  await button('Done').click();
  await button('Map').click();
  const preview = (river: string) => button(new RegExp('^' + river + ',.*weekend estimate, score'));
  await expect(preview('Pine')).toBeVisible();
  await button('Compare weekend routes').click();
  await expect(button(/^Change route 2, Willow,/)).toBeVisible();
  await button('Add third route').click();
  await button(/^Choose Cedar,/).click();
  await expect(button(/^Change route 3, Cedar,/)).toBeVisible();
  await button('Done').click();
  await button('List').click();
  await button('Compare weekend routes').click();
  await expect(button(/^Change route 3, Cedar,/)).toBeVisible();
  await button('Remove third route').click();
  await button('Done').click();
  await button('Map').click();
  await button('Previous weekend route').click();
  await expect(preview('Willow')).toBeVisible();
  await expect(page.getByText('Route 3 of 3')).toBeVisible();
  await button('Next weekend route').click();
  await expect(preview('Pine')).toBeVisible();
  await button('Next weekend route').click();
  await expect(preview('Cedar')).toBeVisible();
  await button('Show all weekend routes').click();
  await expect(preview('Pine')).toBeVisible();
  await button('List').click();
  await expect(page.getByText('Top weekend pick')).toBeVisible();
});
