import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
});

test('route pages retain every published note and agree on camping and hazard labels', async ({ page }) => {
  const { river } = fixture.result;
  const watchFor = ['Dam', 'Low water', 'Debris', 'Construction', 'Private banks and a low-water crossing.', 'Final hazard.'];
  const accessCaveats = ['Parking', 'Bridge', 'Launch', 'Traffic', 'Check water-quality advisories.', 'Last landing note.'];
  const logistics = { ...river.logistics, watchFor, accessCaveats, campingClassification: 'nearby_basecamp',
    camping: 'No on-route camping is documented. Verify nearby campgrounds separately.' };
  const safetyProfile = { ...river.safetyProfile, riskLevel: 'advanced' };
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river: { ...river, logistics, safetyProfile } },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByText('Route hazards', { exact: true })).toBeVisible();
  await expect(page.getByText('Advanced hazards', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Expand safety details, Advanced hazards', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'About this route' })).toHaveCount(0);
  await expect(page.getByText(logistics.camping, { exact: true })).toHaveCount(0);
  for (const note of watchFor) await expect(page.getByText(note, { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'About this route' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Route logistics' })).toBeVisible();
  await expect(page.getByText(logistics.camping, { exact: true })).toHaveCount(1);
  for (const note of accessCaveats) await expect(page.getByText(note, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Check nearby sites', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Camp nearby', { exact: true })).toHaveCount(0);
});

test('multiday facts keep the full itinerary in About and preserve special source notices', async ({ page }) => {
  await page.clock.setFixedTime(new Date(fixture.generatedAt));
  const { river, liveData } = fixture.result;
  const estimatedPaddleTime = 'Plan 3 days / 2 nights with confirmed camps, shuttles and daylight margin';
  const summary = 'Verify local conditions because the gauge is downstream.';
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, liveData: { ...liveData, summary },
      river: { ...river, distanceLabel: 'About 30 river miles', estimatedPaddleTime } },
  } }));
  await page.goto('/river/' + river.slug);
  const identity = page.getByTestId('route-identity');
  await expect(identity.getByText('About 30 mi', { exact: true })).toBeVisible();
  await expect(identity.getByText('3 days / 2 nights', { exact: true })).toBeVisible();
  await expect(identity).not.toContainText('confirmed camps');
  await expect(page.getByText(summary, { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Show Access section' }).click();
  await expect(page.getByText('Paddle time: ' + estimatedPaddleTime)).toBeVisible();
});

test('an expired online assessment shows one warning and retains the earlier skip reason', async ({ page }) => {
  const { river } = fixture.result;
  const warning = 'The conditions assessment expired. Refresh before relying on a current call.';
  const prior = 'The take-out is closed.';
  await page.clock.setFixedTime(new Date(fixture.generatedAt));
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, winterValidUntil: fixture.generatedAt,
      readiness: { status: 'skip', label: 'Skip', reason: prior } },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByText('Call unavailable', { exact: true })).toBeVisible();
  const decision = page.getByTestId('route-decision-summary');
  await expect(decision).toContainText(warning + ' ' + prior);
  await expect(page.getByText(warning)).toHaveCount(1);
  await decision.getByRole('button', { name: 'Show call details' }).click();
  await expect(page.getByText(warning)).toHaveCount(1);
  await expect(decision.getByText(/^Gauge observed .*Weather observed /)).toBeVisible();
});

test('a degraded source keeps the distinct part of a partially repeated warning', async ({ page }) => {
  const { river, liveData } = fixture.result;
  const reason = 'Water levels need verification.';
  const extra = 'The downstream weather station is offline.';
  await page.clock.setFixedTime(new Date(fixture.generatedAt));
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, readiness: { status: 'verify', label: 'Verify', reason },
      liveData: { ...liveData, overall: 'degraded', summary: reason + ' ' + extra } },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByText(reason)).toHaveCount(1);
  await expect(page.getByText(extra, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show Access section' }).click();
  await expect(page.getByText(reason + ' ' + extra, { exact: true })).toBeVisible();
});

test('a saved route snapshot does not advertise a fresh call', async ({ page }) => {
  const { river } = fixture.result;
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00Z'));
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, snapshotStatus: 'stale', result: { ...fixture.result, readiness: {
      status: 'verify', label: 'Verify', reason: 'Last recorded warning.',
    } },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByText('Last recorded caution: Last recorded warning.', { exact: true })).toBeVisible();
  await expect(page.getByTestId('route-facts').getByText('None listed', { exact: true })).toBeVisible();
  await expect(page.getByText('Call unavailable', { exact: true })).toBeVisible();
  await expect(page.getByText(/^(Current score unavailable|Saved conditions|Update needed|Score [0-9]+)$/)).toHaveCount(0);
  await expect(page.getByTestId('saved-route-notice')).toContainText('Saved ');
  await expect(page.getByRole('button', { name: 'Refresh cached conditions' })).toBeVisible();
  await expect(page.getByText(/^Gauge observed .*Weather observed /)).toBeVisible();
  await page.getByRole('button', { name: 'Show saved explanation' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Hide saved explanation' })).toBeVisible();
  await expect(page.getByText(/^(Watch closely|Paddle today|Live readings)$/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Show Access section' }).click();
  await expect(page.getByRole('button', { name: /Call unavailable, Put-in$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Score \d+.*Take-out$/ })).toHaveCount(0);
});

test('a narrow screen offers direct access without losing the reach or the selected section', async ({ page }) => {
  const { river } = fixture.result;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(new Date(fixture.generatedAt));
  await page.emulateMedia({ colorScheme: 'dark' });
  const name = 'South Fork American River';
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, groupCounts: { [river.riverId]: 2 }, result: { ...fixture.result, river: { ...river, name } },
  } }));
  await page.goto('/river/' + river.slug);
  const tabs = page.getByTestId('route-section-tabs');
  await expect(tabs).toBeInViewport({ ratio: 1 });
  await expect(tabs.getByRole('button')).toHaveCount(3);
  const access = page.getByRole('button', { name: 'Show Access section' });
  await expect(access).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Jump to route access' })).toHaveCount(0);
  const today = tabs.getByRole('button', { name: 'Show Today section' });
  await expect(today).toHaveAttribute('aria-pressed', 'true');
  await expect(today).toHaveCSS('background-color', 'rgb(131, 207, 174)');
  for (const tab of await tabs.getByRole('button').all()) {
    expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  const row = (await tabs.boundingBox())!;
  expect(row.y).toBeGreaterThan((await page.getByRole('button', { name: 'More route actions' }).boundingBox())!.y);
  const call = page.getByTestId('route-call');
  await expect(call).toBeInViewport({ ratio: 1 });
  const banner = (await call.boundingBox())!;
  expect(row.y + row.height).toBeLessThanOrEqual(banner.y);
  expect(banner.y + banner.height).toBeLessThanOrEqual((await page.getByTestId('route-decision-summary').boundingBox())!.y);
  await expect(call.getByRole('heading')).toHaveCSS('font-size', '24px');
  const identity = page.getByTestId('route-identity');
  const compare = page.getByTestId('route-bar').getByRole('button', { name: 'Compare 2 routes on ' + name });
  await expect(compare).toBeInViewport({ ratio: 1 });
  expect((await compare.boundingBox())!.height).toEqual(44);
  expect((await page.getByTestId('route-bar').boundingBox())!.height).toBe(48);
  await expect(compare).toHaveText(/Compare/);
  const title = identity.getByTestId('route-detail-title');
  await expect(title).toHaveAccessibleName(river.reach);
  for (const point of river.reach.split(' to ')) {
    await expect(title.getByText(point, { exact: true })).toBeInViewport({ ratio: 1 });
  }
  const header = await identity.getByRole('heading', { name, exact: true }).boundingBox();
  expect(header!.y).toBeGreaterThanOrEqual((await compare.boundingBox())!.y + (await compare.boundingBox())!.height);
  expect(header!.x + header!.width).toBeLessThanOrEqual(320);
  // The pinned controls and expanded title share a dark background even on direct visits.
  await expect.poll(() => compare.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const layers = document.elementsFromPoint(rect.left + 2, rect.top + 2);
    const backdrop = layers.map(layer => getComputedStyle(layer).backgroundColor)
      .find(color => color !== 'rgba(0, 0, 0, 0)');
    return backdrop;
  })).toBe(await identity.evaluate(el => getComputedStyle(el).backgroundColor));
  await expect(identity).toHaveCSS('background-color', 'rgb(22, 79, 66)');
  await access.press('Enter');
  await expect(access).toHaveCSS('background-color', 'rgb(131, 207, 174)');
  await expect(call).toHaveCount(0);
  await expect(page.getByTestId('route-bar').getByRole('button', { name: /^Bookmark route/ })).toBeInViewport();
  await expect(page.getByTestId('route-decision-summary')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Download trip', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Plan this route' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Map and directions' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Show Access section' }).first()).toHaveAttribute('aria-pressed', 'true');
});

test('Access works before the first overview resize notification', async ({ page }) => {
  const { river } = fixture.result;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    // Simulate a fast keyboard jump while the browser is still laying out the overview.
    const observe = ResizeObserver.prototype.observe;
    ResizeObserver.prototype.observe = function (target, options) {
      if (target.querySelector(':scope > [data-testid="route-identity"]')) return;
      observe.call(this, target, options);
    };
  });
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: fixture }));
  await page.goto('/river/' + river.slug);
  await page.getByRole('button', { name: 'Show Access section' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Map and directions' })).toBeInViewport({ ratio: 1 });
});

test('the header collapses and a single tab row stays pinned across long and short sections', async ({ page }) => {
  await page.clock.setFixedTime(new Date(fixture.generatedAt));
  const { river } = fixture.result;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, groupCounts: { [river.riverId]: 2 },
  } }));
  await page.goto('/river/' + river.slug);
  const identity = page.getByTestId('route-identity');
  const bar = page.getByTestId('route-bar');
  const compare = bar.getByRole('button', { name: 'Compare 2 routes on ' + river.name });
  await expect(compare).toHaveText(/Compare 2 routes/);
  await expect(page.getByRole('heading', { name: 'River conditions' })).toBeVisible();
  await expect(page.getByText(fixture.result.liveData.summary, { exact: true })).toHaveCount(0);
  await expect(bar.getByText('Back', { exact: true })).toBeVisible();
  const access = page.getByRole('button', { name: 'Show Access section' });
  await expect(access).toBeInViewport({ ratio: 1 });
  const expectPinned = async () => {
    await expect(bar.getByText(river.name, { exact: true })).toBeVisible();
    await expect(compare).toBeInViewport({ ratio: 1 });
    await expect(access).toHaveCount(1);
    await expect.poll(async () => Math.abs((await page.getByTestId('route-section-tabs').boundingBox())!.y - (await bar.boundingBox())!.height - 4)).toBeLessThan(2);
  };
  await access.click();
  await expectPinned();
  await page.getByRole('heading', { name: 'Access notes' }).scrollIntoViewIfNeeded();
  await expectPinned();
  await expect(page.getByRole('button', { name: 'Show Reports section' })).toHaveCount(0);
  const today = page.getByRole('button', { name: 'Show Today section' });
  await page.getByRole('button', { name: 'Show Outlook section' }).press('Enter');
  await expect(page.getByTestId('route-call')).toHaveCount(0);
  await expectPinned();
  await today.press('Enter');
  await expect(page.getByTestId('route-call')).toBeInViewport({ ratio: 1 });
  await expect(today).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('heading', { name: 'Community updates' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Add report', exact: true })).toBeInViewport();
  await expectPinned();
  await identity.scrollIntoViewIfNeeded();
  await expect(bar.getByText('Back', { exact: true })).toBeVisible();
});

test('a reach with multiple separators remains one complete route title', async ({ page }) => {
  const river = { ...fixture.result.river, reach: 'North landing to Lake Park to South landing (return loop)' };
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByTestId('route-identity').getByRole('heading', { name: river.reach, exact: true })).toBeVisible();
});

test('planning pages keep proxy limits above actions and weather and sources in Today', async ({ page }) => {
  const { river } = fixture.result;
  const estimatedPaddleTime = 'About 4 hours plus additional time for scouting and portages.';
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river: { ...river, scoreEligibility: 'planning', estimatedPaddleTime } },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByText(/Proxy gauge only.*Verify conditions locally/)).toBeInViewport();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await expect(page.getByRole('button', { name: 'Set route alert' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Close route actions' }).click();
  await expect(page.getByText(/^Score [0-9]/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open source gauge' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Why proxy routes are not scored' })).toBeVisible();
  await page.getByRole('button', { name: 'Show Access section' }).click();
  await expect(page.getByText('Paddle time: ' + estimatedPaddleTime, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Planning route, Take-out$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Show Outlook section' }).first().click();
  await expect(page.getByRole('heading', { name: 'Proxy gauge trend' })).toBeVisible();
  await expect(page.getByText(/^(Upcoming outlook|Saved outlook|Score history|Set a rating alert)$/)).toHaveCount(0);
});

test('changing a landing keeps its note, map coordinates and shuttle direction together', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (text: string) => localStorage.setItem('qa:coordinates', text),
    } });
    window.open = ((url: string | URL) => {
      localStorage.setItem('qa:opened', String(url));
      return null;
    }) as typeof window.open;
  });
  const { river } = fixture.result;
  const accessPoints = river.accessPoints.map(point => ({ ...point, note: 'Note for ' + point.id }));
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river: { ...river, accessPoints } },
  } }));
  await page.goto('/river/' + river.slug);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Show Access section').click();
  await expect(page.getByText('15.2 mi', { exact: true })).toBeVisible();
  const putIn = accessPoints.find(point => point.id === 'baldwin-lake')!;
  const takeOut = accessPoints.at(-1)!;
  await button('Select Put-in, currently ' + accessPoints[0].name).click();
  await button('Put-in: ' + putIn.name).click();
  await expect(page.getByText(putIn.note, { exact: true })).toBeVisible();
  for (const [landing, letter, color] of [
    [/, Put-in$/, 'A', 'rgb(33, 95, 206)'],
    [/, Take-out$/, 'B', 'rgb(245, 180, 49)'],
  ] as const) {
    const pin = page.getByRole('button', { name: landing });
    await expect(pin.getByText(letter, { exact: true })).toBeVisible();
    await expect(pin.getByText(letter, { exact: true }).locator('..')).toHaveCSS('background-color', color);
  }
  await expect(page.getByText(takeOut.note, { exact: true })).toBeVisible();
  await expect(button('Open ' + accessPoints[0].name + ' in maps')).toHaveCount(0);
  const facts = page.getByTestId('route-facts');
  await expect(facts.getByText('Segment distance')).toBeVisible();
  await expect(facts.getByText('Segment time')).toBeVisible();
  await expect(facts.getByText('15.2 mi')).toHaveCount(0);
  for (const [label, point] of [['put-in', putIn], ['take-out', takeOut]] as const) {
    const expected = point.latitude.toFixed(4) + ', ' + point.longitude.toFixed(4);
    const copy = button('Copy ' + label + ' coordinates ' + expected);
    await copy.press('Enter');
    await expect(copy).toContainText('Copied');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('qa:coordinates'))).toBe(expected);
  }
  const coords = (point: typeof putIn) => point.latitude + ',' + point.longitude;
  for (const point of [putIn, takeOut]) {
    await button('Open ' + point.name + ' in maps').click();
    await expect.poll(() => page.evaluate(() => new URL(localStorage.getItem('qa:opened')!).searchParams.get('query')))
      .toBe(coords(point));
  }
  await button('Reverse shuttle direction').click();
  await button('Open shuttle directions in Google Maps').click();
  await expect.poll(() => page.evaluate(() => {
    const params = new URL(localStorage.getItem('qa:opened')!).searchParams;
    return [params.get('origin'), params.get('destination')];
  })).toEqual([coords(takeOut), coords(putIn)]);
  await page.getByRole('button', { name: 'More route actions' }).click();
  await button('Plan this route').click();
  await expect(page.getByRole('dialog')).toContainText(putIn.name);
  await expect(page.getByRole('dialog')).toContainText(takeOut.name);
});

test('Outlook leads with tomorrow, followed by the weekend, hourly weather and gauge trend', async ({ page }) => {
  const { river, outlooks } = fixture.result;
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, outlooks: [...outlooks].reverse() },
  } }));
  await page.goto('/river/' + river.slug);
  await page.getByRole('button', { name: 'Show Outlook section' }).first().click();
  const tomorrow = page.getByText('Tomorrow', { exact: true });
  await expect(tomorrow).toBeInViewport();
  const original = outlooks.find(item => item.id === 'tomorrow')!.explanation;
  const more = page.getByRole('button', { name: 'Show full forecast for Tomorrow' });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText(original, { exact: true })).toHaveCount(0);
  await expect(page.getByText(/No thunderstorm signal · 8% rain chance · winds up to 15 mph/)).toBeVisible();
  await more.press('Enter');
  await expect(page.getByText(original, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Hide full forecast for Tomorrow' }).press('Space');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  const order = await page.getByText(/^(Tomorrow|Weekend \(.*\)|Weather through today|Weather in the saved update|Weather reference|Recent gauge trend|Score history|Route alerts|Sources)$/).allTextContents();
  expect(order).toEqual(['Tomorrow', expect.stringMatching(/^Weekend/), expect.stringMatching(/^Weather/),
    'Recent gauge trend', 'Score history', 'Route alerts', 'Sources']);
});

for (const [width, height, score] of [[390, 844, 70], [320, 640, 100], [320, 568, 0]]) {
  test(`Today shows ${score} out of 100 beside the verdict at ${width} × ${height}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(fixture.generatedAt));
    await page.setViewportSize({ width, height });
    const { river } = fixture.result;
    await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
      ...fixture, result: { ...fixture.result, score, rating: score === 0 ? 'No-go' : score === 100 ? 'Strong' : 'Fair',
        readiness: { status: score === 0 ? 'skip' : 'ready', reason: 'Test conditions.' } },
    } }));
    await page.goto('/river/' + river.slug);
    const panel = page.getByTestId('route-call');
    const heading = panel.getByRole('heading');
    const number = panel.getByTestId('route-call-score');
    await expect(number).toHaveAccessibleName(`Score ${score} out of 100`);
    await expect(panel.getByText('Live readings')).toBeVisible();
    const value = number.getByText(String(score), { exact: true });
    await expect(value).toHaveCSS('color', await heading.evaluate(el => getComputedStyle(el).color));
    await expect(value).toHaveCSS('font-size', width === 320 ? '28px' : '30px');
    await expect(number.getByText('/100', { exact: true })).toHaveCSS('font-size', '12px');
    const bounds = (await heading.boundingBox())!;
    expect((await number.boundingBox())!.x).toBeGreaterThan(bounds.x + bounds.width);
    expect((await panel.boundingBox())!.height).toBeLessThanOrEqual(height < 600 ? 52 : 72);
    await expect(number).toBeInViewport({ ratio: 1 });
  });
}

test('the narrow route call keeps its warning once and switches from ages to exact readings in Details', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(new Date(fixture.generatedAt));
  const { river } = fixture.result;
  const caution = 'Recent rise from 4,750 to 7,920 cfs in 3h. Check upstream releases.';
  const change = '24h change: 4,360 cfs (rising).';
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, readiness: { status: 'skip', label: 'Skip', reason: [caution, change, caution].join(' ') } },
  } }));
  await page.goto('/river/' + river.slug);
  const summary = page.getByTestId('route-decision-summary');
  await expect(summary.getByText(caution + ' ' + change, { exact: true })).toBeVisible();
  await expect(summary.getByText('Why skip')).toHaveCount(0);
  await expect(summary.getByText('Gauge 42m ago · Weather 27m ago')).toBeVisible();
  const call = page.getByText('Skip today', { exact: true }).first();
  await expect(call).toBeVisible();
  await expect(call).toHaveCSS('font-size', '24px');
  expect((await call.boundingBox())!.height).toBeLessThanOrEqual(30);
  await summary.getByRole('button', { name: 'Show call details' }).click();
  await expect(summary.getByText(/^Gauge observed .*Weather observed /)).toBeVisible();
});

test('withheld ratings keep distinct daily lows, shared warnings and full dated details', async ({ page }) => {
  const { river, outlooks } = fixture.result;
  const explanation = '2027-01-02 — Freezing air. Forecast low 28°F. Water temperature unknown. ' +
    '2027-01-03 — Freezing air. Forecast low 32°F. Water temperature unknown.';
  const weekend = { ...outlooks[1], id: 'weekend', label: 'Weekend', availability: 'withheld',
    explanation, score: null, scoreRange: null, rating: null, confidence: null };
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, outlooks: [weekend] },
  } }));
  await page.goto('/river/' + river.slug);
  await page.getByRole('button', { name: 'Show Outlook section' }).click();
  await expect(page.getByText('Paddling rating unavailable')).toBeVisible();
  await expect(page.getByText('No forecast', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Sat, Jan 2 low 28°F · Sun, Jan 3 low 32°F')).toBeVisible();
  await expect(page.getByText('Freezing air. Water temperature unknown.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show full forecast for Weekend' }).press('Enter');
  await expect(page.getByText(explanation.replace('2027-01-02', 'Sat, Jan 2').replace('2027-01-03', 'Sun, Jan 3'), { exact: true })).toBeVisible();
});

test('the actions menu leaves save visible and reveals trip actions, alerts and sharing from the keyboard', async ({ page }) => {
  await page.route('**/api/rivers/' + fixture.result.river.slug + '.json', route => route.fulfill({ json: fixture }));
  await page.goto('/river/' + fixture.result.river.slug);
  const menu = page.getByRole('button', { name: 'More route actions' });
  const alert = page.getByRole('button', { name: 'Set route alert' });
  const share = page.getByRole('button', { name: 'Share route' });
  await expect(page.getByRole('button', { name: /^Bookmark route/ })).toBeVisible();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(alert).toBeHidden();
  await expect(share).toBeHidden();
  const trips = page.getByRole('button', { name: /^(Plan this route|Download trip)$/ });
  await expect(trips).toHaveCount(0);
  await menu.press('Space');
  await expect(trips).toHaveCount(2);
  await expect(trips.first()).toBeInViewport();
  await expect(trips.last()).toBeInViewport();
  await expect(alert).toBeVisible();
  await expect(share).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(alert).toBeHidden();
  await expect(share).toBeHidden();
});

for (const stale of [false, true]) {
  test(`planning routes show ${stale ? 'recorded' : 'current'} winter cautions under the tabs without a score`, async ({ page }) => {
    const { river } = fixture.result;
    await page.clock.setFixedTime(new Date(fixture.generatedAt));
    const reason = 'Possible ice. Check the channel and both access points before launch.';
    const winter = { code: 'possible-ice', reason, exclude: true, cap: 74, source: 'https://example.org/ice' };
    await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
      ...fixture, snapshotStatus: stale ? 'stale' : 'fresh',
      result: { ...fixture.result, winter, river: { ...river, scoreEligibility: 'planning' } },
    } }));
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/river/' + river.slug);
    const warning = page.getByText(reason, { exact: true });
    await expect(warning).toHaveCount(1);
    const tabs = page.getByTestId('route-section-tabs');
    await expect(tabs).toBeInViewport({ ratio: 1 });
    expect((await tabs.boundingBox())!.y).toBeLessThan((await warning.boundingBox())!.y);
    await expect(warning).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(stale ? 'Last recorded winter caution' : 'Winter conditions', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Score [0-9]|^Live readings$/)).toHaveCount(0);
    await expect(page.getByTestId('route-call-score')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'View source report' })).toBeVisible();
    await page.getByRole('button', { name: 'Show Access section' }).click();
    await expect(warning).toBeAttached();
    await expect(page.getByRole('button', { name: /Planning route, Put-in$/ })).toBeVisible();
  });
}

test('hourly forecast separates observed readings and supports keyboard and swipe navigation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { river, weather } = fixture.result;
  const time = Date.parse(fixture.generatedAt);
  // Keep the forecast current while allowing the ScrollView event clock to advance.
  await page.clock.install({ time: new Date(time) });
  const todayHourly = Array.from({ length: 8 }, (_, i) => ({
    ...weather.todayHourly[0], time: new Date(time + i * 3600000).toISOString(), temperatureF: 61 + i,
    precipProbability: [0, 55, null, 100, 5, 10, 15, 20][i],
  }));
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, weather: { ...weather, temperatureF: 56, todayHourly } },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByText('Observed', { exact: true })).toBeVisible();
  await expect(page.getByText('56°F', { exact: true })).toBeVisible();
  const later = page.getByRole('button', { name: 'Show later forecast hours' });
  const earlier = page.getByRole('button', { name: 'Show earlier forecast hours' });
  const hours = page.getByTestId('forecast-hours');
  for (const section of ['Today', 'Outlook']) {
    await page.getByRole('button', { name: 'Show ' + section + ' section' }).click();
    // Let the section jump finish before scrolling inside the new panel.
    await expect.poll(async () => (await page.getByTestId('route-section-tabs').boundingBox())!.y).toBeLessThan(55);
    await expect(page.getByRole('heading', { name: 'Hourly forecast', exact: true })).toBeVisible();
    await expect(hours.getByText('This hour', { exact: true })).toBeVisible();
    await expect(hours.getByText('61°F', { exact: true })).toBeVisible();
    await expect(hours.getByText('Rain chance unavailable', { exact: true })).toBeAttached();
    const bars = hours.getByTestId('precipitation-bar');
    await expect(bars).toHaveCount(7);
    expect(await bars.evaluateAll(nodes => nodes.slice(0, 3).map(node => (node as HTMLElement).style.width)))
      .toEqual(['0%', '55%', '100%']);
    await expect(hours.locator('svg circle')).toHaveCount(8);
    await hours.evaluate(node => node.scrollIntoView({ block: 'center' }));
    await expect(hours.getByText('61°F', { exact: true })).toBeInViewport();
    await expect(earlier).toBeDisabled();
    await expect(later).toBeEnabled();
    await later.press('Enter');
    await expect(earlier).toBeEnabled();
    await expect.poll(() => hours.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
    await earlier.press('Space');
    await expect(earlier).toBeDisabled();
    for (let i = 0; i < todayHourly.length && await later.isEnabled(); i++) {
      const before = await hours.evaluate(node => node.scrollLeft);
      await later.press('Enter', { delay: 150 });
      await expect.poll(() => hours.evaluate(node => node.scrollLeft)).toBeGreaterThan(before);
      if (await hours.evaluate(node => node.scrollLeft + node.clientWidth >= node.scrollWidth - 1)) break;
    }
    await expect(later).toBeDisabled();
    await expect(earlier).toBeEnabled();
    await expect.poll(() => hours.evaluate(node => node.scrollWidth - node.scrollLeft - node.clientWidth)).toBeLessThanOrEqual(1);
    await hours.evaluate(node => node.scrollIntoView({ block: 'center' }));
    await expect(hours.getByText('68°F', { exact: true })).toBeInViewport();
    await hours.evaluate(node => { node.scrollLeft = 0; });
    await expect(earlier).toBeDisabled();
    await expect(later).toBeEnabled();
  }
});

test('an expired window keeps the score driver visible and separates timing from winter hazards', async ({ page }) => {
  const reason = 'The 10 a.m. to 4 p.m. local paddle window has passed. Check the next outlook.';
  const temperatureExplanation = 'Cold air reduces trip comfort.';
  const { river, scoreBreakdown } = fixture.result;
  await page.clock.setFixedTime(new Date(fixture.generatedAt));
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, score: 72, rating: 'Fair', explanation: reason,
      readiness: { status: 'verify', label: 'Verify', reason },
      winter: { code: 'past', reason, cap: 74, exclude: true },
      checklist: [{ label: 'Weather window', detail: reason, status: 'watch' }],
      scoreBreakdown: { ...scoreBreakdown, riverQuality: 80, finalScore: 72, rawTripScore: 72, capReasons: [reason],
        temperatureExplanation, temperatureAdjustment: -8, rainAdjustment: 0, windAdjustment: 0, comfortAdjustment: 0 },
    },
  } }));
  await page.goto('/river/' + river.slug);
  const summary = page.getByTestId('route-decision-summary');
  await expect(page.getByTestId('route-call')).toContainText('Paddle window ended');
  await expect(page.getByTestId('route-call')).not.toContainText('Live readings');
  await expect(summary).toContainText(temperatureExplanation);
  await expect(summary).toContainText('Paddle window');
  await expect(summary).not.toContainText('Winter conditions');
  await page.getByRole('button', { name: 'Show call details' }).click();
  await page.getByRole('button', { name: 'Expand score explanation' }).click();
  const link = summary.getByRole('button', { name: reason });
  await expect(link).toHaveCount(1);
  await link.press('Enter');
  await expect(page.getByRole('button', { name: 'Show Outlook section' })).toHaveAttribute('aria-pressed', 'true');
  await expect(summary).toHaveCount(0);
});

test('a changed weekend is identified explicitly and leaves Today reachable', async ({ page }) => {
  const { river, outlooks } = fixture.result;
  const label = 'Weekend (Jan 9-Jan 10)';
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, outlooks: outlooks.map(row => row.id === 'weekend' ? { ...row, label } : row) },
  } }));
  const params = new URLSearchParams({ source: 'weekend', weekendLabel: 'Weekend (Jan 2-Jan 3)' });
  await page.goto('/river/' + river.slug + '?' + params);
  await expect(page.getByRole('button', { name: 'Show Outlook section' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/The weekend you selected is no longer available/)).toBeVisible();
  await expect(page.getByText(label, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show Today section' }).click();
  await expect(page.getByTestId('route-call')).toBeVisible();
  await expect(page.getByText(/The weekend you selected is no longer available/)).toHaveCount(0);
});

test('critical flags lead the collapsed hazard panel without displacing the other warnings', async ({ page }) => {
  const { river } = fixture.result;
  const safetyProfile = { ...river.safetyProfile, riskLevel: 'advanced', safetyNotes: ['Verify the takeout with local staff.'],
    hazards: ['strainers', 'low_head_dam', 'whitewater', 'mandatory_takeout'] };
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river: { ...river, safetyProfile } },
  } }));
  await page.goto('/river/' + river.slug);
  const priorities = page.getByText(/^(Mandatory takeout|Low-head dam|Strainers|Whitewater)$/);
  await expect(priorities).toHaveText(['Mandatory takeout', 'Low-head dam', 'Strainers', 'Whitewater']);
  const first = page.getByText('Mandatory takeout', { exact: true });
  const other = page.getByText('Strainers', { exact: true });
  expect((await first.boundingBox())!.y).toBeLessThan((await other.boundingBox())!.y);
  await page.getByRole('button', { name: 'Expand safety details, Advanced hazards' }).click();
  await expect(page.getByText(safetyProfile.safetyNotes[0])).toBeVisible();
  await expect(priorities).toHaveCount(4);
});

test('expanded score separates the starting value, gains, losses and applied limit', async ({ page }) => {
  const { river, scoreBreakdown } = fixture.result;
  await page.clock.setFixedTime(new Date(fixture.generatedAt));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, score: 69, rating: 'Fair', readiness: { status: 'verify', reason: 'Review the readings.' },
      scoreBreakdown: { ...scoreBreakdown, riverQuality: 80, windAdjustment: -8, rainAdjustment: 0,
        temperatureAdjustment: -3, comfortAdjustment: 4, rawTripScore: 73, finalScore: 69,
        capReasons: ['First limit.', 'Second limit.', 'Additional source warning.'] } },
  } }));
  await page.goto('/river/' + river.slug);
  await page.getByRole('button', { name: 'Show call details' }).click();
  await page.getByRole('button', { name: 'Expand score explanation' }).click();
  const summary = page.getByTestId('route-decision-summary');
  await expect(summary).toContainText('River starting score80');
  await expect(summary).toContainText('Added pointsComfort+4');
  await expect(summary).toContainText('Reduced the scoreWind-8Temperature-3');
  await expect(summary).toContainText('No change · Rain');
  await expect(summary).toContainText('Score limit-4');
  await expect(summary).toContainText('Additional source warning.');
  await expect(summary).toContainText('Today’s score69/100');
  await page.getByRole('button', { name: 'Collapse score explanation' }).click();
  await expect(summary).not.toContainText('River starting score');
});

for (const stale of [true, false]) {
  test(`a ${stale ? 'saved' : 'withheld'} call cannot present a past window or a total as current`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(fixture.generatedAt));
    const { river } = fixture.result;
    const winter = stale ? { code: 'past', reason: 'The paddle window has passed.', cap: 74, exclude: true } : undefined;
    await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
      ...fixture, snapshotStatus: stale ? 'stale' : 'fresh', result: { ...fixture.result, winter },
    } }));
    await page.goto('/river/' + river.slug);
    await expect(page.getByTestId('route-call')).toContainText('Call unavailable');
    await expect(page.getByTestId('route-call')).not.toContainText('Paddle window ended');
    await page.getByRole('button', { name: 'Show Outlook section' }).click();
    await page.getByRole('button', { name: 'Expand score explanation' }).click();
    await expect(page.getByText('River starting score')).toBeVisible();
    await expect(page.getByText('Today’s score', { exact: true })).toHaveCount(0);
  });
}
