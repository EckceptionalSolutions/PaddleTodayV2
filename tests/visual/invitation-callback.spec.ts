import { test, expect, type Page } from '@playwright/test';
import { trip, plan, uid } from './account-fixture';

test.skip(process.env.PADDLETODAY_TEST_AUTH !== '1', 'Requires isolated auth fixtures.');
const id = 'trip-test-join000001', a = 'a'.repeat(64), b = 'b'.repeat(64), email = 'alex@example.test';
const url = (token: string) => `/trips/?id=${id}#invite=${token}`;
const pending = (page: Page) => page.evaluate(() => localStorage.getItem('trip-pending-invite'));
const join = (page: Page) => page.getByRole('button', { name: 'Join trip', exact: true });

async function setup(page: Page) {
  const issued = Math.floor(Date.now() / 1000);
  const encode = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const token = `${encode({ alg: 'none' })}.${encode({ sub: uid, user_id: uid, iat: issued, exp: issued + 3600, auth_time: issued })}.fixture`;
  const sent: string[] = [], previews: string[] = [], joins: string[] = [], created: string[] = [];
  await page.route('**/securetoken.googleapis.com/**', route => route.abort());
  await page.route('**/identitytoolkit.googleapis.com/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith(':sendOobCode')) {
      sent.push(route.request().postDataJSON().continueUrl);
      return route.fulfill({ json: { email } });
    }
    if (path.endsWith(':signInWithEmailLink')) return route.fulfill({ json: { localId: uid, email, idToken: token, refreshToken: 'fixture-refresh', expiresIn: '3600' } });
    if (path.endsWith(':lookup')) return route.fulfill({ json: { users: [{ localId: uid, email, emailVerified: true, providerUserInfo: [{ providerId: 'password', rawId: email, email }] }] } });
    return route.abort();
  });
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/trips/invitation') {
      const token = route.request().postDataJSON().token;
      previews.push(token);
      return route.fulfill({ json: { invitation: { title: token === a ? 'Earlier invitation' : 'Replacement invitation', date: trip.date } } });
    }
    if (path === '/api/trips/migrate') return route.fulfill({ json: { migrated: true, recovery: {} } });
    if (path === '/api/trips') return route.fulfill({ json: { trips: created.length ? [trip] : [], logs: [], nextCursor: null } });
    if (path.startsWith('/api/trips/') && route.request().method() === 'POST') {
      const command = route.request().postDataJSON().command;
      if (command.type === 'join') joins.push(command.token);
      if (command.type === 'create') created.push(command.plan.title);
      return route.fulfill({ json: { trip: { ...trip, id: path.split('/').pop() } } });
    }
    return route.fulfill({ json: { rivers: [] } });
  });
  return { sent, previews, joins, created };
}

async function requestEmail(page: Page, sent: string[], token = a) {
  await page.goto(url(token));
  await page.getByRole('button', { name: 'Continue with email' }).click();
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByRole('button', { name: 'Send sign-in link' }).click();
  await expect(page.getByText(/Check your email for a sign-in link/)).toBeVisible();
  const callback = new URL(sent.at(-1)!);
  expect(callback.hash).toBe('#invite=' + token);
  callback.searchParams.set('mode', 'signIn');
  callback.searchParams.set('oobCode', 'fake-action');
  callback.searchParams.set('apiKey', 'account-ux-test-key');
  return callback;
}

test('email callback without a fragment restores its invitation and keeps guest work separate', async ({ page }) => {
  const { sent, joins, created } = await setup(page);
  const callback = await requestEmail(page, sent);
  await page.evaluate(({ plan, id }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('paddletoday-trips', 1);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('state', 'readwrite');
      tx.objectStore('state').put(JSON.stringify({ id, plan }), 'trip-guest-draft');
      tx.objectStore('state').put(JSON.stringify({ editing: { ...plan, title: 'Draft notes' }, editingId: '', logEdit: null }), 'trip-editor:guest');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }), { plan, id: trip.id });
  callback.hash = '';
  await page.goto(callback.href);
  await expect(join(page)).toBeEnabled();
  expect(new URL(page.url()).hash).toBe('#invite=' + a);
  expect(await pending(page)).toBeNull();
  expect(created).toEqual([plan.title]);
  await page.reload();
  await expect(join(page)).toBeEnabled();
  expect(joins).toEqual([]);
  await join(page).click();
  await expect(page.getByText(/You joined the trip/)).toBeVisible();
  expect(joins).toEqual([a]);
  await page.goto('/trips/');
  await expect(page.locator('[name="title"]')).toHaveValue('Draft notes');
});

test('explicit callback fragment takes precedence, sign-out clears the active invite and any stored fallback', async ({ page }) => {
  const { sent, previews, joins } = await setup(page);
  const callback = await requestEmail(page, sent);
  callback.hash = '#invite=' + b;
  await page.goto(callback.href);
  await expect(join(page)).toBeEnabled();
  await expect(page.getByText('Replacement invitation')).toBeVisible();
  expect(previews.at(-1)).toBe(b);
  // A separate, unfinished handoff in another tab must not survive sign-out.
  await page.evaluate(({ id, token }) => localStorage.setItem('trip-pending-invite', JSON.stringify({ id, token })), { id, token: a });
  await page.locator('[data-account-trigger]').click();
  await page.locator('[data-account-sign-out]').click();
  await expect(page.getByRole('button', { name: 'Continue with email' })).toBeEnabled();
  expect(joins).toEqual([]);
  expect.soft(new URL(page.url()).hash).toBe('');
  expect.soft(await pending(page)).toBeNull();
  expect(await page.locator('[data-account-sign-in]').evaluate((link: HTMLAnchorElement) => link.hash)).toBe('');
  await page.goto('/account/web/?id=' + id);
  await expect(page.getByRole('button', { name: 'Continue with email' })).toBeEnabled();
  expect(previews).toEqual([a, b]);
});

test('plain account visits never replay an email invitation', async ({ page }) => {
  const { sent, previews } = await setup(page);
  await requestEmail(page, sent);
  await page.goto('/account/web/?id=' + id);
  await expect(page.getByRole('button', { name: 'Continue with email' })).toBeEnabled();
  expect(previews).toEqual([a]);
});

test('an earlier email callback without a fragment cannot claim a later invitation for the same trip', async ({ page }) => {
  const { sent, previews, joins } = await setup(page);
  const first = await requestEmail(page, sent);
  await page.evaluate(() => sessionStorage.removeItem('trip-email-sent'));
  await page.goto('/trips/');
  const second = await requestEmail(page, sent, b);
  first.hash = '';
  second.hash = '';
  await page.goto(first.href);
  await expect.poll(() => new URL(page.url()).pathname).toBe('/trips/');
  expect.soft(previews).toEqual([a, b]);
  expect.soft(await pending(page)).not.toBeNull();
  await page.goto(second.href);
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Finish email sign-in' }).click();
  await expect(join(page)).toBeEnabled();
  expect(previews.at(-1)).toBe(b);
  expect(joins).toEqual([]);
  expect(await pending(page)).toBeNull();
});

test('an older explicit email callback preserves a newer replacement handoff', async ({ page }) => {
  const { sent, previews } = await setup(page);
  const first = await requestEmail(page, sent);
  await page.evaluate(() => sessionStorage.removeItem('trip-email-sent'));
  await page.goto('/trips/');
  await requestEmail(page, sent, b);
  const staged = await pending(page);
  await page.goto(first.href);
  await expect(join(page)).toBeEnabled();
  expect(previews).toEqual([a, b, a]);
  expect(await pending(page)).toBe(staged);
});

test('account-menu sign-in carries the current replacement link without exposing its token in the query', async ({ page }) => {
  await setup(page);
  await page.goto(url(a));
  await expect(page.getByText('Earlier invitation')).toBeVisible();
  await page.goto(url(b));
  await expect(page.getByText('Replacement invitation')).toBeVisible();
  await page.locator('[data-account-trigger]').click();
  await page.locator('[data-account-sign-in]').click();
  const target = new URL(page.url());
  expect(target.pathname).toBe('/account/web/');
  expect(target.searchParams.get('id')).toBe(id);
  expect(target.search).not.toContain(b);
  expect(target.hash).toBe('#invite=' + b);
  await expect(page.getByText('Replacement invitation')).toBeVisible();
  expect(await pending(page)).toBeNull();
});
