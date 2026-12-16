import { referralSessionCounts } from '../../scripts/lib/referral-sessions';
import { statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Exercise the built planner without map tiles, telemetry, or a live data service.
  const root = resolve('dist');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const path = resolve(root, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (url.origin !== new URL(test.info().project.use.baseURL!).origin || !path.startsWith(root + sep)
      || !statSync(path, { throwIfNoEntry: false })?.isFile()) return route.abort();
    return route.fulfill({ path });
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
});

const slug = 'bois-brule-river-stones-winneboujou';
const partner = 'test-partner';
const storageKey = 'paddletoday.embed-referral.v1';

async function interceptTracker(page: Page, delayed = false) {
  await page.route('https://cloud.umami.is/script.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `window.events = [];
      window.startTestTracker = () => { window.umami = { track(name, data) {
        const event = window.paddleTelemetry('event', { website: 'test', name, data });
        if (event) window.events.push(event);
      } }; };
      ${delayed ? '' : 'window.startTestTracker();'}`,
  }));
  return (name: string) => page.evaluate(key =>
    (window as any).events.filter((item: { name: string }) => item.name === key), name);
}

test('AI referrals keep only the provider, signal and public landing page through a delayed tracker', async ({ page }) => {
  const events = await interceptTracker(page, true);
  const path = '/rivers/' + slug + '/';
  await page.goto(path + '?utm_source=chatgpt.com&note=private-marker#private-marker');
  await page.evaluate(() => {
    history.replaceState(null, '', location.pathname);
    (window as any).startTestTracker();
  });
  await expect.poll(() => events('AI referral')).toEqual([{
    website: 'test', hostname: new URL(page.url()).hostname, url: path, name: 'AI referral',
    data: { ai_source: 'chatgpt', ai_signal: 'utm', platform: 'web' },
  }]);
  expect(await events('Route card referral')).toHaveLength(0);
  expect(await page.evaluate(() => JSON.stringify((window as any).events))).not.toContain('private-marker');
  await page.goto('/');
  await page.evaluate(() => (window as any).startTestTracker());
  await expect.poll(() => page.evaluate(() => (window as any).events.length)).toBeGreaterThan(0);
  expect(await events('AI referral')).toHaveLength(0);
});

test('AI referrals use a recognized referring site and respect opt-out', async ({ page }) => {
  const events = await interceptTracker(page);
  await page.goto('/', { referer: 'https://claude.ai/chat/private-marker' });
  await expect.poll(() => events('AI referral')).toHaveLength(1);
  expect((await events('AI referral'))[0].data).toEqual({ ai_source: 'claude', ai_signal: 'referrer', platform: 'web' });
  expect(await page.evaluate(() => JSON.stringify((window as any).events))).not.toContain('private-marker');
  await page.evaluate(() => localStorage.setItem('umami.disabled', '1'));
  await page.goto('/?utm_source=chatgpt.com');
  expect(await events('AI referral')).toHaveLength(0);
});

test('a shared guide attributes actions on the landing page without sending query values', async ({ page }) => {
  const events = await interceptTracker(page);
  const path = '/rivers/youghiogheny-river-lower-yough-ohiopyle-bruner-run/';
  const tags = 'utm_source=share_card&utm_medium=user_share';
  await page.goto(path + '?' + tags + '&note=private-marker');
  await expect.poll(() => events('Route view')).toHaveLength(1);
  await page.evaluate(() => history.replaceState(null, '', location.pathname));
  await page.locator('[data-favorite-button]:visible').first().click();
  for (const selector of ['[data-access-takeout-directions]', '[data-trip-gpx]']) {
    await page.locator(selector).evaluate((link: HTMLAnchorElement) => {
      window.addEventListener('click', event => event.preventDefault(), { once: true });
      link.click();
    });
  }
  for (const name of ['Route view', 'Toggle favorite', 'Open route directions', 'Export GPX']) {
    const [event] = await events(name);
    expect(event.data.share_source).toBe('share_card');
    expect(event.data.embed_partner).toBeUndefined();
    expect(event.url).toBe(name === 'Open route directions' ? '/rivers/' : path);
  }
  expect((await events('Open route directions'))[0].data).toEqual({ share_source: 'share_card' });
  expect((await events('route_save_added'))[0].data).toEqual({});
  expect(await events('Route card referral')).toHaveLength(0);
  expect(await page.evaluate(() => JSON.stringify((window as any).events))).not.toContain('private-marker');

  for (const query of ['', '?utm_source=share_card', '?' + tags + '&utm_medium=referral', '?' + tags + '&utm_source=other']) {
    await page.goto(path + query);
    await expect.poll(() => events('Route view')).toHaveLength(1);
    expect((await events('Route view'))[0].data.share_source).toBeUndefined();
  }
});

for (const scenario of ['save', 'opt out', 'timeout', 'unknown partner', 'late tracker']) {
  test('pending partner lookup with ' + scenario, async ({ page }) => {
    const events = await interceptTracker(page, scenario === 'late tracker');
    let resume!: () => void;
    const pause = new Promise<void>(resolve => { resume = resolve; });
    const lookup = page.waitForRequest('**/embed-attribution.json');
    await page.route('**/embed-attribution.json', async route => {
      await pause;
      if (scenario === 'timeout') return route.abort();
      await route.fulfill({ json: { routes: [slug], partners: scenario === 'unknown partner' ? [] : [partner] } });
    });
    await page.goto('/rivers/' + slug + '/?utm_campaign=route-embed&utm_medium=referral&utm_source=' + partner + '&utm_content=' + slug);
    await lookup;
    const stored = () => page.evaluate(key => sessionStorage.getItem(key), storageKey);
    const button = page.locator('[data-favorite-button]:visible').first();
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    if (scenario !== 'late tracker') {
      await expect.poll(() => events('route_save_added')).toHaveLength(1);
      expect((await events('route_save_added'))[0].data).toEqual({});
    }
    if (scenario === 'timeout') {
      // Leave validation suspended. The original action must still be counted once without a tag.
      await expect.poll(() => events('Toggle favorite'), { timeout: 5000 }).toHaveLength(1);
      expect((await events('Toggle favorite'))[0].data.embed_partner).toBeUndefined();
      expect(await stored()).toBeNull();
      resume();
      return;
    }
    if (scenario === 'opt out') await page.evaluate(() => localStorage.setItem('umami.disabled', '1'));
    const finished = page.waitForEvent('requestfinished', req => req.url().endsWith('/embed-attribution.json'));
    resume();
    await finished;
    if (scenario === 'opt out') {
      expect(await stored()).toBeNull();
      expect(await events('Route card referral')).toHaveLength(0);
      expect(await events('Toggle favorite')).toHaveLength(0);
      return;
    }
    if (scenario === 'late tracker') {
      await expect.poll(stored).not.toBeNull();
      await page.evaluate(() => (window as any).startTestTracker());
      await expect.poll(() => events('route_save_added')).toHaveLength(1);
      expect((await events('route_save_added'))[0].data).toEqual({});
    }
    await expect.poll(() => events('Route card referral')).toHaveLength(1);
    await expect.poll(() => events('Toggle favorite')).toHaveLength(1);
    const tagged = await page.evaluate(() => (window as any).events
      .filter((item: { name: string }) => ['Route card referral', 'Toggle favorite'].includes(item.name))
      .map(({ name, data }: { name: string; data: object }) => ({ name, data, offsetMs: 0 })));
    expect(tagged.map((event: { name: string }) => event.name)).toEqual(['Route card referral', 'Toggle favorite']);
    const count = scenario === 'unknown partner' ? 0 : 1;
    expect(referralSessionCounts([{ partner, slug }], {
      population: 'controlled', complete: true, sessions: [{ audience: 'controlled', events: tagged }],
    })).toEqual({ controlled: { referredSessions: count, sessionsWithNewSave: count }, external: null });
    expect((await events('Toggle favorite'))[0].data).toMatchObject({
      label: 'save', embed_route: slug, embed_partner: scenario === 'unknown partner' ? 'unattributed' : partner,
    });
  });
}
