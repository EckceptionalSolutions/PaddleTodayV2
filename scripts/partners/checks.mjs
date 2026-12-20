import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { openStore, migration } from './store.mjs';
import { handler } from './desk.mjs';
import { rentals } from './sources.mjs';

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
      check: { checked: at, generated: at, live: true },
    },
    {
      slug: 'second',
      reach: 'Second',
      river: 'Another',
      station: 'test-2',
      preview: 'https://example.org/second',
      check: { checked: at, generated: at, live: true },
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
function fixture(t) {
  const db = openStore(':memory:');
  t.after(() => db.close());
  db.sync([lead], [], { sample: verified });
  return db;
}
const change = (db, action, changes = {}) =>
  db.update({ tag: 'sample', revision: db.list()[0].revision, action, changes });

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
