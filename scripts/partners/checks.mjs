import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { openStore, migration } from './store.mjs';
import { handler } from './desk.mjs';
import { criteria, recordReview, qualification } from './qualification.mjs';
import { rentals } from './sources.mjs';
import { makeDraft } from './email.mjs';

const at = new Date().toISOString();
const lead = {
  tag: 'sample',
  name: 'Sample',
  state: 'Texas',
  url: 'https://example.org/',
  routes: [
    {
      slug: 'start-end',
      reach: 'Start to end',
      river: 'Example',
      station: 'test-1',
      preview: 'https://example.org/preview',
      catalogHash: 'version',
      check: {
        checked: at,
        generated: at,
        observed: at,
        live: true,
        mobile: true,
        desktop: true,
        routeLink: true,
        gaugeLink: true,
        station: 'test-1',
      },
    },
    {
      slug: 'second',
      reach: 'Second',
      river: 'Another',
      station: 'test-2',
      preview: 'https://example.org/second',
      catalogHash: 'version',
      check: {
        checked: at,
        generated: at,
        observed: at,
        live: true,
        mobile: true,
        desktop: true,
        routeLink: true,
        gaugeLink: true,
        station: 'test-1',
      },
    },
  ],
};
const verified = {
  exact: true,
  active: true,
  recipient: 'team@example.org',
  contact: lead.url,
  reviewed: at,
};
const assessment = {
  slug: 'start-end',
  match: 'Exact',
  next: 'Review the draft',
  reviewer: 'Tester',
  ...Object.fromEntries(
    ['itinerary', ...criteria].map((k) => [k, { rating: 'Pass', note: 'Checked ' + k, links: [lead.url] }]),
  ),
};
function fixture(t, qualified = true) {
  const db = openStore(':memory:');
  t.after(() => db.close());
  db.sync([lead], [], { sample: verified });
  if (qualified) change(db, 'qualify', assessment);
  return db;
}
const change = (db, action, changes = {}) =>
  db.update({ tag: 'sample', revision: db.list()[0].revision, action, changes });

test('a preview offer can replace the link while the selected card still needs verification', (t) => {
  const db = fixture(t);
  const body = 'Our river card shows conditions for Start to End. Would you like a preview for your rental page?';
  change(db, 'save', { body });
  assert.equal(db.list()[0].status, 'review');
  const unavailable = structuredClone(lead);
  unavailable.routes[0].check.mobile = false;
  db.sync([unavailable], []);
  assert.equal(db.list()[0].status, 'research');
  assert.throws(() => change(db, 'approve', { confirm: true }));
  db.sync([lead], []);
  change(db, 'qualify', { ...assessment, safety: { ...assessment.safety, rating: 'Review' } });
  assert.equal(db.list()[0].status, 'research');
});

test('new pitches export a dated inline image with matching HTML and plain preview links', async (t) => {
  const db = fixture(t);
  const tagged = structuredClone(lead);
  const preview = 'https://paddletoday.com/embed/routes/second/?partner=sample&preview=1';
  tagged.routes[1].preview = preview;
  db.sync([tagged], []);
  change(db, 'select', { slug: 'second' });
  const x = db.list()[0];
  const url = preview + '&score=0';
  assert.ok(x.body.includes(url) && x.body.indexOf(url) < x.body.indexOf('daily paddle score'));
  assert.ok(x.body.includes('recreational paddler'));
  const raw = await makeDraft(null, x, async (_, route, target) => {
    assert.equal(target, url);
    assert.equal(route.slug, 'second');
    return { date: 'Jan 5, 2026', jpeg: Buffer.from('example') };
  });
  const parts = raw.split('Content-Transfer-Encoding: base64\r\n\r\n').slice(1)
    .map((s) => Buffer.from(s.split('\r\n--')[0], 'base64').toString());
  assert.equal(parts[0].replaceAll('\r\n', '\n').trim(), x.body);
  assert.equal(parts[1].split(url.replaceAll('&', '&amp;')).length, 3);
  assert.match(parts[1], /Example preview · Jan 5, 2026/);
  assert.ok(parts[1].includes('src="cid:' + raw.match(/Content-ID: <([^>]+)>/)[1] + '"'));
  assert.equal(parts[2], 'example');
  assert.match(raw, /^X-Unsent: 1\r\n/);
  assert.match(raw, /Content-Disposition: inline/);
  await assert.rejects(makeDraft(null, { ...x, subject: 'Test\r\nCc: other' }), /subject/);
  await assert.rejects(makeDraft(null, { ...x, recipient: 'x@y.com,other@y.com' }), /address/);
  await assert.rejects(makeDraft(null, { ...x, body: x.body.replace(url, preview) }), /conditions-only/);
  await assert.rejects(makeDraft(null, { ...x, tag: 'other' }), /selected route/);
});

test('conditions-only links retain the selected route, partner and preview flag', (t) => {
  const db = fixture(t);
  const tagged = structuredClone(lead);
  const preview = 'https://paddletoday.com/embed/routes/start-end/?partner=sample&preview=1';
  tagged.routes[0].preview = preview;
  db.sync([tagged], []);
  change(db, 'qualify', assessment);
  change(db, 'save', { exact: true });
  const conditions = preview + '&score=0';
  for (const link of [preview, conditions]) {
    change(db, 'save', { body: 'Here is the card.\n' + link });
    assert.equal(db.list()[0].status, 'review');
  }
  for (const link of [
    conditions.replace('sample', 'other'),
    conditions.replace('start-end', 'second'),
    conditions.replace('&preview=1', ''),
    conditions + '&score=1',
    conditions + '&partner=other',
  ]) {
    change(db, 'save', { body: conditions + '\n' + link });
    assert.equal(db.list()[0].status, 'research');
  }
});

test('a preview offer cannot excuse wrong links, empty fields or absent business information', (t) => {
  const db = fixture(t);
  const body = 'May I send a preview?';
  for (const link of ['https://example.org/preview?partner=other', 'https://example.org/embed/routes/other/', 'paddletoday.com/embed/routes/wrong/']) {
    change(db, 'save', { body: body + '\n' + link });
    assert.equal(db.list()[0].status, 'research');
  }
  change(db, 'save', { body: 'Here is a preview. Are you open?' });
  assert.equal(db.list()[0].status, 'research');
  change(db, 'save', { body });
  assert.equal(db.list()[0].status, 'review');
  for (const field of ['subject', 'body', 'recipient', 'contact', 'active', 'exact']) {
    const value = db.list()[0][field];
    change(db, 'save', { [field]: typeof value === 'boolean' ? false : '' });
    assert.equal(db.list()[0].status, 'research');
    change(db, 'save', { [field]: value });
  }
});

test('migration preserves legacy holds, sends and drafts without duplicates', (t) => {
  const db = fixture(t);
  const entries = migration(
    '| Sample | Email | Prior contact | 1 | Dec 1 | — | Wait |\n## Interaction history\nSample history',
  );
  db.sync([lead], entries);
  db.sync([lead], entries);
  const [x] = db.list();
  assert.equal(db.list().length, 1);
  assert.deepEqual(x.legacy.log, ['Sample history']);
  assert.equal(x.status, 'research');
  assert.throws(() => change(db, 'approve', { confirm: true }));
});
test('review snapshots are versioned, never delivered, and edits reset approval', (t) => {
  const db = fixture(t);
  const [x] = db.list();
  assert.equal(x.status, 'review');
  assert.throws(() => change(db, 'approve'));
  assert.throws(() => change(db, 'send'));
  change(db, 'approve', { confirm: true });
  assert.equal(db.list()[0].status, 'approved');
  assert.equal(JSON.parse(db.history('sample')[0].details).body, x.body);
  assert.throws(() =>
    db.update({
      tag: 'sample',
      action: 'save',
      revision: x.revision,
      changes: { recipient: 'other@example.org' },
    }),
  );
  change(db, 'save', { notes: 'My note', subject: 'Revised' });
  db.sync([lead], []);
  assert.equal(db.list()[0].status, 'review');
  assert.equal(db.list()[0].subject, 'Revised');
  change(db, 'select', { slug: 'second' });
  assert.equal(db.list()[0].status, 'research');
  assert.match(db.list()[0].body, /example.org\/second/);
});
test('unavailable cards, duplicate mailboxes, opt-outs and changed routes block approval', (t) => {
  const db = fixture(t);
  const unavailable = structuredClone(lead);
  unavailable.routes[0].check.live = false;
  db.sync([unavailable], []);
  assert.throws(() => change(db, 'approve', { confirm: true }));
  db.sync([lead, { ...lead, tag: 'alias' }], [], { alias: verified });
  assert.ok(db.list().every((x) => x.blockers.some((b) => b.includes('Mailbox'))));
  change(db, 'suppressed');
  db.sync([lead], []);
  assert.equal(db.list()[0].status, 'suppressed');
  assert.throws(() => change(db, 'pending'));
});
test('rechecking altered and removed trips cannot carry over an approval', (t) => {
  const db = fixture(t);
  change(db, 'approve', { confirm: true });
  const updated = structuredClone(lead);
  updated.routes[0].station = 'other';
  db.sync([updated], []);
  assert.ok(!db.list()[0].exact);
  assert.equal(db.list()[0].status, 'research');
  db.sync([], []);
  assert.equal(db.list()[0].status, 'hold');
  db.sync([updated], []);
  assert.equal(db.list()[0].status, 'hold');
});
test('directory providers stay separate from confirmed route matches', (t) => {
  const db = fixture(t);
  const entries = rentals(
    '<h2 id="rentals">Rentals</h2><h3>Bob&#x27;s Boats</h3><p>Public listing</p><h2>Other</h2><h3>Unrelated</h3>',
  );
  assert.deepEqual(entries, [{ name: "Bob's Boats", detail: 'Public listing' }]);
  db.sync([lead, { tag: 'boats', name: entries[0].name, directory: entries[0].detail, routes: [] }], []);
  assert.equal(db.list()[1].status, 'research');
  assert.equal(db.list()[1].routes.length, 0);
});
test('the desk denies untrusted hosts, missing keys, cross-origin edits and delivery', async (t) => {
  const db = fixture(t);
  const app = createServer(handler(db, 'secret'));
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => app.close());
  const base = 'http://127.0.0.1:' + app.address().port;
  const headers = {
    Authorization: 'Bearer secret',
    Origin: 'http://127.0.0.1:47831',
    'Content-Type': 'application/json',
  };
  assert.equal((await fetch(base + '/partners', { headers })).status, 403);
  const { request } = await import('node:http');
  const send = (path, extra = {}, method = 'GET') =>
    new Promise((resolve, reject) => {
      const req = request(base + path, { method, headers: { Host: '127.0.0.1:47831', ...extra } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
  assert.equal(await send('/partners'), 401);
  assert.equal(await send('/partners', headers), 200);
  assert.equal(await send('/review', { ...headers, Origin: 'https://example.org' }, 'POST'), 403);
  assert.equal(await send('/send', headers, 'POST'), 404);
  assert.equal(await send('/cards/../key', headers), 404);
});

test('evidence is mandatory, per itinerary, and cannot be bypassed with the old checkbox', (t) => {
  const db = fixture(t, false);
  const approve = () => change(db, 'approve', { confirm: true });
  assert.throws(approve);
  for (const bad of [
    { match: 'Guess' },
    { safety: undefined },
    { sources: { ...assessment.sources, links: [] } },
    { product: { ...assessment.product, links: ['file:///wrong'] } },
  ]) {
    assert.throws(() => change(db, 'qualify', { ...assessment, ...bad }));
  }
  for (const key of criteria) {
    change(db, 'qualify', { ...assessment, [key]: { ...assessment[key], rating: 'Review' } });
    assert.throws(approve);
  }
  change(db, 'qualify', assessment);
  approve();
  change(db, 'qualify', { ...assessment, slug: 'second', match: 'Partial' });
  assert.equal(db.list()[0].status, 'approved');
  change(db, 'qualify', { ...assessment, match: 'Near' });
  change(db, 'save', { exact: true });
  assert.throws(approve);
  assert.equal(db.list()[0].routes[1].qualification.review.match, 'Partial');
});
test('stale evidence, a changed catalog and bad product checks invalidate qualification', (t) => {
  const db = fixture(t);
  const state = () => db.list()[0].routes[0].qualification.state;
  assert.equal(state(), 'Qualified');
  const real = Date.now;
  t.mock.method(Date, 'now', () => real() + 31 * 86400000);
  assert.equal(state(), 'Expired');
  t.mock.restoreAll();
  for (const key of ['mobile', 'desktop', 'routeLink', 'gaugeLink', 'observed']) {
    const updated = structuredClone(lead);
    updated.routes[0].check[key] = false;
    db.sync([updated], []);
    assert.equal(state(), 'Review');
  }
  db.sync([lead], []);
  change(db, 'approve', { confirm: true });
  const updated = structuredClone(lead);
  updated.routes[0].catalogHash = 'new access';
  db.sync([updated], []);
  assert.equal(state(), 'Expired');
  assert.equal(db.list()[0].status, 'research');
  assert.equal(db.list()[0].routes[0].qualification.review.match, 'Exact');
});

test('Bergheim separates the public route from independently verified commercial logistics', () => {
  const route = structuredClone(lead.routes[0]);
  route.slug = 'guadalupe-river-fm3351-state-park';
  route.source = lead.url;
  route.check.flowVerified = true;
  route.check.flowGuard = { validUntil: new Date(Date.now() + 3600000).toISOString() };
  const input = { ...assessment };
  assert.throws(() => recordReview(route, input), /rating/);
  for (const name of ['boarding', 'limits', 'season', 'pickup']) input[name] = { ...assessment.access };
  const check = () => qualification(route, recordReview(route, input));
  assert.equal(check().state, 'Qualified');
  input.pickup.rating = 'Review';
  assert.equal(check().routeQuality, 'Pass');
  assert.equal(check().state, 'Review');
  input.match = 'Customer fit';
  input.itinerary = { ...assessment.itinerary, links: ['https://example.net/'] };
  assert.throws(check, /customer fit/);
  input.itinerary = assessment.itinerary;
  assert.equal(check().state, 'Qualified');
  input.pickup.rating = 'Fail';
  assert.equal(check().state, 'Review');
  input.pickup.rating = 'Review';
  for (const k of criteria) {
    input[k] = { ...assessment[k], rating: 'Review' };
    assert.equal(check().state, 'Review');
    input[k] = assessment[k];
  }
  route.check.flowVerified = false;
  assert.equal(check().state, 'Review');
  route.check.flowVerified = true;
  input.match = 'Exact';
  input.pickup.rating = 'Pass';
  input.pickup.links = ['https://example.net/'];
  assert.throws(check, /operator/);
  input.pickup.links = [lead.url];
  route.check.flowGuard.validUntil = at;
  assert.equal(check().state, 'Review');
  const saved = recordReview(route, input);
  route.catalogHash = 'new';
  assert.equal(qualification(route, saved).state, 'Expired');
});

for (const slug of ['suwannee-river-spirit-suwannee-state-park', 'suwannee-river-white-springs-outpost']) {
  test(slug + ' requires separate overnight and operator evidence even for exact endpoints', () => {
    const route = structuredClone(lead.routes[0]);
    route.slug = slug;
    route.source = 'https://www.suwanneeoutpost.com/overnight-trips';
    route.check.flowVerified = true;
    route.check.flowGuard = { validUntil: new Date(Date.now() + 3600000).toISOString() };
    const input = { ...assessment };
    for (const key of ['boarding', 'limits', 'season', 'pickup'])
      input[key] = { ...assessment.access, links: [route.source] };
    assert.throws(() => recordReview(route, input), /rating/);
    input.overnight = { ...assessment.access, rating: 'Review' };
    const saved = recordReview(route, input);
    assert.equal(qualification(route, saved).routeQuality, 'Pass');
    assert.equal(qualification(route, saved).state, 'Review');
    input.match = 'Customer fit';
    input.itinerary = { ...assessment.itinerary, links: [route.source] };
    assert.equal(qualification(route, recordReview(route, input)).state, 'Review');
    route.check.flowVerified = false;
    assert.equal(qualification(route, saved).routeQuality, 'Review');
  });
}
