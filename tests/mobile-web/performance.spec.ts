import { expect, test, type Locator, type Page } from '@playwright/test';
import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import { readFileSync } from 'node:fs';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };
import { nearbyBoardRoutes, eligibleTodayPick, selectHomeRanking, buildBoardSnapshot, selectSkipExample } from '../../apps/mobile/src/lib/ranking';
import { reportPerformance } from '../../scripts/mobile-performance/report.mjs';

const slug = fixture.result.river.slug;
const asset = JSON.parse(readFileSync('public/data/canonical-river-geometries/routes/' + slug + '.json', 'utf8'));
const location = { latitude: 45.08, longitude: -93.2, label: 'Test city', source: 'search' as const };
const rivers = Array.from({ length: 420 }, (_, i) => ({
  ...fixture.result, score: 70 + (i * 37 % 25), readiness: { ...fixture.result.readiness, status: 'ready' },
  river: { ...fixture.result.river, latitude: location.latitude + (i % 30) / 50,
    slug: i ? 'test-' + i : slug, name: i ? 'Test River ' + i : 'Rice Creek', riverId: 'river-' + i },
  summary: { cardText: 'Local fixture', shortExplanation: 'Test conditions', gaugeNow: 'QA' },
}));

async function mark(target: Locator, event: string) {
  await target.evaluate((element, name) => {
    performance.clearMarks('input');
    element.addEventListener(name, () => performance.mark('input'), { once: true, capture: true });
  }, event);
}

async function elapsed(page: Page, startup = false) {
  return page.evaluate(async cold => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return performance.now() - (cold ? 0 : performance.getEntriesByName('input')[0].startTime);
  }, startup);
}

async function measure(page: Page) {
  page.setDefaultTimeout(12_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(city => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify(city));
  }, location);
  await page.route('https://**', route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page, rivers);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, { json: { rivers } }));
  await page.route('**/api/rivers/' + slug + '.json', route => route.fulfill({ json: fixture }));
  await page.route('**/api/rivers/' + slug + '/geometry.json', route =>
    route.fulfill({ json: { routeId: slug, geometry: asset.geometry } }));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const open = page.getByRole('button', { name: 'Search for a river or route', exact: true });
  await open.waitFor();
  const startup = await elapsed(page, true);
  await open.click();
  const field = page.getByRole('textbox', { name: 'Search rivers and routes' });
  await mark(field, 'input');
  await field.fill('Rice Creek');
  const result = page.getByRole('button', { name: 'View Rice Creek: ' + fixture.result.river.reach, exact: true });
  await result.waitFor();
  const search = await elapsed(page);
  await mark(result, 'click');
  const geometry = page.waitForResponse(response => response.url().endsWith('/geometry.json') && response.ok());
  await result.click();
  const access = page.getByRole('button', { name: 'Show Access section' }).first();
  await access.waitFor();
  const navigation = await elapsed(page);

  await mark(access, 'click');
  await access.click();
  await (await geometry).finished();
  await page.getByRole('button', { name: /^Select Put-in, currently / }).waitFor();
  await page.locator('[aria-label^="Peltier Lake boat launch,"]').first().waitFor();
  const accessMap = await elapsed(page);
  const scrollFrame = await page.getByRole('button', { name: /^Select Put-in, currently / }).evaluate(async target => {
    const scroller = [...document.querySelectorAll<HTMLElement>('div')].find(el =>
      el.contains(target) && el.clientHeight > 250 && el.scrollHeight - el.clientHeight > 200 && /auto|scroll/.test(getComputedStyle(el).overflowY));
    if (!scroller) throw new Error('No scrollable Access view');
    const start = performance.now();
    for (let i = 0; i < 20; i++) {
      scroller.scrollTop = (i + 1) * 10;
      await new Promise(requestAnimationFrame);
    }
    if (scroller.scrollTop < 190) throw new Error('Scroll did not complete');
    return (performance.now() - start) / 20;
  });
  return { startup, search, navigation, accessMap, scrollFrame };
}

test('mobile performance budget', async ({ browser, baseURL }) => {
  test.skip(!process.env.MOBILE_WEB_EXPORT_CHECK || !process.env.MOBILE_PERFORMANCE, 'Run with an isolated production export');
  test.setTimeout(150_000);
  const samples: Record<string, number[]> = {};
  for (let i = 0; i < 6; i++) {
    const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
    try {
      const values = await measure(page);
      if (i) for (const [name, value] of Object.entries(values)) (samples[name] ??= []).push(value);
    } finally { await page.close(); }
  }
  const source = rivers as unknown as RiverSummaryApiItem[];
  const rows = nearbyBoardRoutes(source, location);
  const boardTimes: number[] = [];
  for (let batch = 0; batch < 12; batch++) {
    const start = performance.now();
    for (let j = 0; j < 30; j++) {
      const nearby = nearbyBoardRoutes(source, location);
      buildBoardSnapshot(nearby);
      selectHomeRanking(nearby.filter(row => eligibleTodayPick(row)), nearby, 'best');
      selectSkipExample(nearby);
    }
    if (batch >= 3) boardTimes.push((performance.now() - start) / 30);
  }
  samples['node-board'] = boardTimes;
  const eligible = rows.filter(row => eligibleTodayPick(row));
  expect(eligible).toHaveLength(420);
  for (const mode of ['best', 'closest', 'score', 'certain'] as const) {
    const times: number[] = [];
    for (let batch = 0; batch < 12; batch++) {
      const start = performance.now();
      for (let j = 0; j < 50; j++) selectHomeRanking(eligible, rows, mode);
      if (batch >= 3) times.push((performance.now() - start) / 50);
    }
    samples['node-' + mode] = times;
  }
  reportPerformance({
    suite: 'mobile-web-420-v1', samples, metadata: { browser: browser.version(), node: process.version },
    referencePath: 'scripts/mobile-performance/reference.json', output: '.local/mobile-performance/web.json',
    limits: {
      startup: [2.5, 500], search: [2.5, 250], navigation: [2.5, 350], accessMap: [2.5, 300], scrollFrame: [1.75, 12],
      'node-board': [3, 1], 'node-best': [3, 0.4], 'node-closest': [3, 1], 'node-score': [3, 1], 'node-certain': [3, 1],
    },
  });
});
