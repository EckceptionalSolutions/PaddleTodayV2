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
