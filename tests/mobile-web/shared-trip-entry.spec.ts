import detail from './fixtures/route-detail.json' with { type: 'json' };
import { expect, test } from '@playwright/test';

test.use({ trace: 'off' });

const id = 'AuditTestTrip0001';
const token = 'AuditFixtureToken0001'.repeat(2);
const trip = {
  id, title: 'Crew launch plan', route: { name: 'Rice Creek', putInName: 'Peltier', takeOutName: 'Long Lake' },
  date: '2030-06-15', launch: '09:30', expectedDate: '2030-06-16', expected: '11:20', timeZone: 'America/Chicago', itinerary: [],
};

for (const key of ['view', 'invite']) {
  for (const firstLaunch of [true, false]) {
    test(`${key} opens the intended trip once on ${firstLaunch ? 'first' : 'returning'} launch`, async ({ page }) => {
      if (!firstLaunch) await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
      let opens = 0;
      await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
      await page.route('**/api/trips/' + (key === 'view' ? 'view' : 'invitation'), route => {
        opens++;
        expect(route.request().postDataJSON()).toMatchObject({ id, token });
        return route.fulfill({ json: key === 'view' ? { trip } : { invitation: trip } });
      });
      const target = '/trips?id=' + id + '&' + key + '=' + token;
      await page.goto(target);
      if (firstLaunch) {
        const enter = page.getByRole('button', { name: 'Explore PaddleToday', exact: true });
        await expect(enter).toBeVisible();
        expect(opens).toBe(0);
        await enter.click();
      }
      await expect(page).toHaveURL(/\/trips\?shared=[a-zA-Z0-9_-]+$/);
      expect(page.url()).not.toContain(token);
      await expect(page.getByText(trip.title, { exact: true })).toBeVisible();
      expect(opens).toBe(1);
    });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test('shared plan recovers and wraps at 320 px in ' + scheme, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    const landing = 'Long Lake regional park north landing past the fishing pier and picnic area';
    let requests = 0;
    await page.route('**/api/trips/view', route => {
      expect(route.request().postDataJSON()).toEqual({ id, token });
      return ++requests === 1 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({
        json: { trip: { ...trip, route: { ...trip.route, takeOutName: landing }, itinerary: [{ id: 'a', time: '09:00', location: 'Parking lot', note: 'Meet the shuttle' }] } },
      });
    });
    await page.goto('/trips?id=' + id + '&view=' + token);
    await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Could not load this shared trip plan' }).last()).toBeVisible();
    await expect(page.getByText(/could not sync|changes are kept/i)).toHaveCount(0);
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByText('Shared trip plan loaded.', { exact: true })).toHaveAttribute('aria-live', 'polite');
    expect(requests).toBe(2);
    const field = page.getByText('Take-out: ' + landing, { exact: true });
    const metrics = await field.evaluate(el => {
      const css = getComputedStyle(el);
      let parent: Element | null = el;
      while (parent && getComputedStyle(parent).backgroundColor === 'rgba(0, 0, 0, 0)') parent = parent.parentElement;
      function lum(color: string) {
        const [r, g, b] = color.match(/\d+/g)!.map(Number).map(value => value / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      const bg = lum(getComputedStyle(parent!).backgroundColor), fg = lum(css.color);
      return { lightText: fg > bg, contrast: (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05), lines: el.clientHeight / parseFloat(css.lineHeight), fits: el.scrollWidth <= el.clientWidth };
    });
    expect(metrics.lightText).toBe(scheme === 'dark');
    expect(metrics.contrast).toBeGreaterThanOrEqual(4.5);
    expect(metrics.lines).toBeGreaterThan(1);
    expect(metrics.fits).toBe(true);
    await expect(page.getByText('Meet the shuttle')).toBeVisible();
  });
}

test('expired view link explains how to recover', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/trips/view', route => route.fulfill({ status: 404, json: {} }));
  await page.goto('/trips?id=' + id + '&view=' + token);
  await expect(page.getByText(/Ask the organizer for a new link/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toHaveCount(0);
});

for (const fresh of [true, false]) for (let i = 0; i < 10; i++) {
  test(`${fresh ? 'fresh' : 'returning'} itinerary ${i + 1}`, async ({ page }) => {
    const linkToken = token + i;
    const linkId = id + i;
    const title = 'Crew itinerary ' + i;
    const stop = 'Shuttle rendezvous ' + i;
    await page.setViewportSize({ width: i % 2 ? 320 : 390, height: 744 });
    await page.emulateMedia({ colorScheme: i % 4 < 2 ? 'light' : 'dark' });
    if (!fresh) await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    const diagnostics: string[] = [];
    page.on('console', m => diagnostics.push(m.text()));
    page.on('request', r => {
      if (r.resourceType() !== 'document') diagnostics.push(r.url(), r.headers().referer || '');
    });
    let calls = 0;
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/trips/view', route => {
      calls++;
      expect(route.request().postDataJSON()).toEqual({ id: linkId, token: linkToken });
      expect(route.request().headers().authorization).toBeUndefined();
      return route.fulfill({ json: { trip: { ...trip, id: linkId, title, itinerary: [{ id: 'stop', time: '09:05', location: 'Ramp', note: stop }] } } });
    });
    await page.goto('/trips?id=' + linkId + (i % 2 ? '#view=' : '&view=') + linkToken);
    if (fresh) {
      const enter = page.getByRole('button', { name: 'Explore PaddleToday', exact: true });
      await expect(enter).toBeVisible();
      expect(calls).toBe(0);
      expect(page.url()).not.toContain(linkToken);
      if (i === 2) { await page.reload(); await expect(enter).toBeVisible(); }
      await enter.click();
    }
    await expect(page.getByText(title, { exact: true })).toBeVisible();
    await expect(page.getByText('Put-in: Peltier')).toBeVisible();
    await expect(page.getByText('Take-out: Long Lake')).toBeVisible();
    await expect(page.getByText('Launch: 2030-06-15 · 09:30')).toBeVisible();
    await expect(page.getByText('Expected return: 2030-06-16 · 11:20')).toBeVisible();
    await expect(page.getByText(stop, { exact: true })).toBeVisible();
    if (i >= 4) {
      await page.addStyleTag({ content: '[dir="auto"] { font-size: 24px !important; line-height: 34px !important; }' });
      expect(await page.getByText(stop, { exact: true }).evaluate(el => {
        const rect = el.getBoundingClientRect();
        return parseFloat(getComputedStyle(el).fontSize) >= 24 && el.scrollWidth <= el.clientWidth && rect.left >= 0 && rect.right <= innerWidth;
      })).toBe(true);
    }
    expect(calls).toBe(1);
    const persisted = await page.evaluate(() => JSON.stringify([location.href, history.state, localStorage]));
    expect(persisted).not.toContain(linkToken);
    expect(diagnostics.join(' ')).not.toContain(linkToken);
  });
}

test('a newer link supersedes an unfinished Welcome and stale results', async ({ page }) => {
  const viewed: string[] = [];
  await page.route('**/api/trips/view', route => {
    const request = route.request().postDataJSON();
    viewed.push(request.id);
    return route.fulfill({ json: { trip: { ...trip, id: request.id, title: request.id } } });
  });
  for (const suffix of ['old', 'new']) {
    await page.goto('/trips?id=' + id + suffix + '#view=' + token + suffix);
    await expect(page.getByRole('button', { name: 'Explore PaddleToday' })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Explore PaddleToday' }).click();
  await expect(page.getByText(id + 'new', { exact: true })).toBeVisible();
  expect(viewed).toEqual([id + 'new']);
});

test('an ambiguous link is rejected without a lookup', async ({ page }) => {
  let called = false;
  await page.route('**/api/trips/**', route => { called = true; return route.abort(); });
  await page.goto('/trips?id=' + id + '&view=' + token + '#invite=' + token);
  await page.getByRole('button', { name: 'Explore PaddleToday' }).click();
  await expect(page.getByText(/Ask the organizer for a new link/)).toBeVisible();
  expect(called).toBe(false);
});

test('resume rechecks revocation and removes a previously visible plan', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  let calls = 0;
  await page.route('**/api/trips/view', route => ++calls === 1 ? route.fulfill({ json: { trip } }) : route.fulfill({ status: 410, json: {} }));
  await page.goto('/trips?id=' + id + '#view=' + token);
  await expect(page.getByText(trip.title, { exact: true })).toBeVisible();
  for (const visibilityState of ['hidden', 'visible']) {
    await page.evaluate(state => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
      Object.defineProperty(document, 'hidden', { configurable: true, value: state === 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    }, visibilityState);
    if (visibilityState === 'hidden') await expect(page.getByText(trip.title, { exact: true })).toHaveCount(0);
  }
  await expect(page.getByText(/Ask the organizer for a new link/)).toBeVisible();
  await expect(page.getByText(trip.title, { exact: true })).toHaveCount(0);
});

const access = { ...trip.route, slug: detail.result.river.slug, putInId: 'peltier-lake', takeOutId: 'long-lake' };

test('an invitation gives a guest a working sign-in handoff without persisting the credential in the return path', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/trips/invitation', route => route.fulfill({ json: { invitation: { title: trip.title, route: access, date: trip.date } } }));
  await page.goto('/trips?id=' + id + '#invite=' + token);
  await expect(page.getByText(trip.title, { exact: true })).toBeVisible();
  const target = new URL(page.url()).search;
  await page.getByRole('button', { name: 'Sign in to join', exact: true }).click({ timeout: 5000 });
  await expect(page).toHaveURL(/\/account/);
  expect(await page.evaluate(() => localStorage.getItem('paddletoday:trip-return'))).toBe('/trips' + target);
  expect(await page.evaluate(() => JSON.stringify([location.href, history.state, localStorage]))).not.toContain(token);
});

test('a failed invitation retries offline and a revoked invitation clears the handoff', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/trips/invitation', route => ++attempts === 1 ? route.abort('internetdisconnected') : route.fulfill({ status: 410, json: {} }));
  await page.goto('/trips?id=' + id + '#invite=' + token);
  await page.getByRole('button', { name: 'Explore PaddleToday' }).click();
  await page.getByRole('button', { name: 'Retry invitation' }).click({ timeout: 5000 });
  await expect(page.getByText(/Ask the organizer for a new link/)).toBeVisible();
  await expect(page.getByRole('button', { name: /join|retry/i })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/Ask the organizer for a new link/)).toBeVisible();
  expect(attempts).toBe(2);
});

for (const fresh of [true, false]) test(`shared itinerary opens ${fresh ? 'current' : 'stale'} conditions for its landing pair and validates access again on return`, async ({ page }) => {
  await page.clock.setFixedTime(new Date(Date.parse(detail.generatedAt) + (fresh ? 0 : 86400_000)));
  let calls = 0;
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/rivers/' + access.slug + '.json', route => route.fulfill({ json: detail }));
  await page.route('**/api/trips/view', route => ++calls === 1 ? route.fulfill({ json: { trip: { ...trip, route: access, status: 'planned' } } }) : route.fulfill({ status: 404, json: {} }));
  await page.goto('/trips?id=' + id + '#view=' + token);
  await page.getByRole('button', { name: 'Check current conditions' }).click({ timeout: 5000 });
  await expect(page).toHaveURL(/\/river\/rice-creek-peltier-to-long-lake/);
  const url = new URL(page.url());
  expect([...url.searchParams.keys()].sort()).toEqual(['putin', 'takeout']);
  expect(url.searchParams.get('putin')).toBe(access.putInId);
  expect(url.searchParams.get('takeout')).toBe(access.takeOutId);
  if (fresh) await expect(page.getByText(/Why this call/i).first()).toBeVisible();
  else {
    await expect(page.getByText('Call unavailable', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Refresh cached conditions' })).toBeVisible();
  }
  await page.goBack();
  await expect(page.getByText(/Ask the organizer for a new link/)).toBeVisible();
  await expect(page.getByText(trip.title, { exact: true })).toHaveCount(0);
  expect(calls).toBe(2);
});

test('leaving an invitation detaches the shared destination and saves the last edit when hidden', async ({ page }) => {
  let calls = 0;
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/trips/invitation', route => {
    calls++;
    return route.fulfill({ json: { invitation: { title: trip.title, route: access, date: trip.date } } });
  });
  await page.goto('/trips?id=' + id + '#invite=' + token);
  await expect(page.getByText(trip.title, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'All trips', exact: true }).click();
  await expect(page).toHaveURL(/\/trips\/?$/);
  await page.getByRole('button', { name: 'Custom route', exact: true }).click();
  const field = page.getByRole('textbox', { name: 'River or location', exact: true });
  await field.fill('Last edit before background');
  const stored = await page.evaluate(async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    // Allow pending storage promises to settle without waiting for the typing debounce.
    await new Promise(resolve => setTimeout(resolve, 0));
    return localStorage.getItem('paddletoday:trip-guest-editor');
  });
  expect(stored).toContain('Last edit before background');
  expect(stored).not.toContain(token);
  expect(stored).not.toContain(trip.title);
  await page.reload();
  await page.getByRole('button', { name: 'Resume draft', exact: true }).click();
  await expect(field).toHaveValue('Last edit before background');
  await expect(page.getByText(trip.title, { exact: true })).toHaveCount(0);
  expect(calls).toBe(1);
});

test('invited guest sees the landing pair, checks conditions and revalidates the invitation on return', async ({ page }) => {
  let calls = 0;
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/rivers/' + access.slug + '.json', route => route.fulfill({ json: detail }));
  await page.route('**/api/trips/invitation', route => ++calls === 1
    ? route.fulfill({ json: { invitation: { title: trip.title, route: access, date: trip.date } } })
    : route.fulfill({ status: 410, json: {} }));
  await page.goto('/trips?id=' + id + '#invite=' + token);
  await expect(page.getByText('Put-in: Peltier', { exact: true })).toBeVisible();
  await expect(page.getByText('Take-out: Long Lake', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Check current conditions' }).click();
  await expect(page).toHaveURL(/\/river\/rice-creek-peltier-to-long-lake/);
  const url = new URL(page.url());
  expect(Object.fromEntries(url.searchParams)).toEqual({ putin: access.putInId, takeout: access.takeOutId });
  expect(url.hash).toBe('');
  await page.goBack();
  await expect(page.getByText(/This invitation is unavailable/)).toBeVisible();
  await expect(page.getByText(trip.title, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign in to join' })).toHaveCount(0);
  expect(calls).toBe(2);
});

for (const slug of ['', access.slug]) test('invitation omits custom meeting names without matching landing IDs on ' + (slug ? 'a catalog trip' : 'a custom trip'), async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const route = { ...access, slug, putInId: '', takeOutId: '', putInName: 'Private meeting place', takeOutName: 'Private home' };
  await page.route('**/api/trips/invitation', request =>
    request.fulfill({ json: { invitation: { title: trip.title, route, date: trip.date } } }));
  await page.goto('/trips?id=' + id + '#invite=' + token);
  await expect(page.getByRole('button', { name: 'Sign in to join' })).toBeVisible();
  await expect(page.getByText(/Private meeting place|Private home/)).toHaveCount(0);
  if (!slug) await expect(page.getByRole('button', { name: 'Check current conditions' })).toHaveCount(0);
});

test('cancelled shared trips are labelled and do not prompt guests to check a launch', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/trips/view', route => route.fulfill({ json: { trip: { ...trip, route: access, status: 'cancelled' } } }));
  await page.goto('/trips?id=' + id + '#view=' + token);
  await expect(page.getByText('This trip was cancelled.')).toBeVisible({ timeout: 5000 });
  await expect(page.getByRole('button', { name: 'Check current conditions' })).toHaveCount(0);
});

for (const [reason, putInId, takeOutId] of [
  ['retired', 'former-launch', 'baldwin-lake'],
  ['reversed', 'baldwin-lake', 'aqua-lane'],
  ['custom', '', ''],
]) test('a shared itinerary with ' + reason + ' landings never silently substitutes the default shuttle', async ({ page }) => {
  await page.clock.setFixedTime(new Date(detail.generatedAt));
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/rivers/' + access.slug + '.json', route => route.fulfill({ json: detail }));
  const route = { ...access, putInId, takeOutId, putInName: 'Crew launch', takeOutName: 'Crew landing' };
  await page.route('**/api/trips/view', request => request.fulfill({ json: { trip: { ...trip, route, status: 'planned' } } }));
  await page.goto('/trips?id=' + id + '#view=' + token);
  await page.getByRole('button', { name: 'Check current conditions' }).click();
  await expect(page.getByText(/Why this call/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  await expect(page.getByText('Route logistics', { exact: true })).toBeVisible();
  await expect(page.getByText('Shuttle directions', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'More route actions' }).click();
  await expect(page.getByRole('button', { name: /^(Share route|Download trip|Plan this route)$/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Close route actions' }).click();
  await expect(page.getByText(/couldn.t match both access points/i)).toBeVisible();
  await page.getByRole('button', { name: 'Review published access' }).click();
  await expect(page.getByText('Drive from Peltier Lake boat launch to Long Lake Regional Park.', { exact: true })).toBeVisible();
  expect(new URL(page.url()).searchParams.has('putin')).toBe(false);
  await page.getByRole('button', { name: 'More route actions' }).click();
  await expect(page.getByRole('button', { name: 'Plan this route', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close route actions' }).click();
  await page.goBack();
  await expect(page.getByText(trip.title, { exact: true })).toBeVisible();
  await expect(page.getByText('Put-in: Crew launch', { exact: true })).toBeVisible();
  await expect(page.getByText('Take-out: Crew landing', { exact: true })).toBeVisible();
});

test('a refreshed catalog cannot pair a retired launch with a different landing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  let offline = false;
  await page.route('**/api/rivers/' + access.slug + '.json', request => offline
    ? request.fulfill({ status: 503, json: {} }) : request.fulfill({ json: detail }));
  await page.goto('/river/' + access.slug + '?putin=aqua-lane&takeout=baldwin-lake');
  const openAccess = page.getByRole('button', { name: 'Show Access section', exact: true }).first();
  await openAccess.click();
  const shuttle = page.getByText('Drive from Aqua Lane / Rice Lake carry-in to Baldwin Lake carry-in.', { exact: true });
  await expect(shuttle).toBeVisible();
  const cacheKey = 'paddletoday-mobile-query-cache';
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), cacheKey)).toContain('river-detail');
  await page.evaluate(key => {
    const cached = JSON.parse(localStorage.getItem(key)!);
    for (const query of cached.clientState.queries) query.state.dataUpdatedAt = Date.now() - 30 * 60 * 1000;
    localStorage.setItem(key, JSON.stringify(cached));
  }, cacheKey);
  offline = true;
  await page.reload();
  const retry = page.getByRole('button', { name: 'Retry route details', exact: true });
  await expect(retry).toBeVisible();
  await openAccess.click();
  await expect(shuttle).toBeVisible();
  const river = detail.result.river;
  const accessPoints = river.accessPoints.filter(point => point.id !== 'aqua-lane');
  await page.route('**/api/rivers/' + access.slug + '.json', request => request.fulfill({
    json: { ...detail, result: { ...detail.result, river: { ...river, accessPoints } } },
  }));
  await retry.click();
  await expect(retry).toBeHidden();
  await expect(page.getByText('Shuttle directions', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Review published access' })).toBeVisible();
});
