import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkMobileLinks } from './check-mobile-links.mjs';

const primary = 'paddletoday.com';
const firebase = 'paddletoday-9933a.firebaseapp.com';
const apple = 'https://app-site-association.cdn-apple.com/a/v1/' + primary;
const relation = 'delegate_permission/common.handle_all_urls';

function responses() {
  const fixtures = new Map();
  for (const [host, folder] of [[primary, 'public'], [firebase, 'firebase-auth-hosting']]) {
    const site = 'https://' + host;
    const load = name => JSON.parse(readFileSync(new URL('../' + folder + '/.well-known/' + name, import.meta.url)));
    const ios = load('apple-app-site-association');
    const android = load('assetlinks.json');
    const { package_name, sha256_cert_fingerprints } = android[0].target;
    fixtures.set(site + '/.well-known/apple-app-site-association', ios);
    fixtures.set(site + '/.well-known/assetlinks.json', android);
    fixtures.set('https://app-site-association.cdn-apple.com/a/v1/' + host, ios);
    const google = 'https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site='
      + encodeURIComponent(site) + '&relation=' + encodeURIComponent(relation);
    fixtures.set(google, {
      statements: sha256_cert_fingerprints.toReversed().map(sha256Fingerprint => ({
        source: { web: { site: site + '.' } }, relation,
        target: { androidApp: { packageName: package_name, certificate: { sha256Fingerprint } } },
      })),
    });
  }
  return fixtures;
}

test('both sites and both provider views must match, regardless of Google certificate order', async () => {
  const expected = responses();
  const result = await checkMobileLinks((url, options) => {
    assert.equal(options.redirect, 'manual');
    assert.equal(options.credentials, 'omit');
    assert.ok(options.signal instanceof AbortSignal);
    const response = Response.json(expected.get(url));
    expected.delete(url);
    return response;
  });
  assert.equal(expected.size, 0);
  assert.equal(result.passed, true);
  assert.equal(result.rows.length, 8);
});

test('a cached Apple 404 with upstream 403 fails even when the direct files match', async () => {
  const fixtures = responses();
  const result = await checkMobileLinks(url => url === apple ? new Response('private text', {
    status: 404, headers: {
      'apple-failure-reason': 'SWCERR00101 Bad HTTP Response: 403 Forbidden private text',
      date: 'Mon, 14 Dec 2026 03:12:24 GMT', age: '2091',
    },
  }) : Response.json(fixtures.get(url)));
  assert.equal(result.passed, false);
  assert.deepEqual(result.rows.filter(row => row.result !== 'matches'), [{
    host: primary, source: 'Apple CDN', status: 404, upstream: 403, date: '2026-12-14T03:12:24.000Z',
    ageSeconds: 2091, result: 'HTTP failure',
  }]);
});

for (const [name, broken] of [
  ['redirect', () => Response.redirect('https://example.invalid/private', 301)],
  ['HTML', () => new Response('private', { headers: { 'content-type': 'text/html' } })],
  ['invalid JSON', () => new Response('private', { headers: { 'content-type': 'application/json' } })],
  ['network failure', () => { throw new Error('private'); }],
  ['missing routes', () => Response.json({ applinks: { details: [] } })],
  ['missing certificate', data => Response.json({ statements: data.statements.slice(1) })],
  ['wrong source', data => {
    data.statements[0].source.web.site = 'https://example.invalid';
    return Response.json(data);
  }],
]) {
  test('rejects ' + name + ' without exposing response or error text', async () => {
    const fixtures = responses();
    const affected = name === 'missing certificate' || name === 'wrong source'
      ? [...fixtures.keys()].find(url => url.startsWith('https://digitalassetlinks.') && url.includes(firebase))
      : apple;
    const result = await checkMobileLinks(url => url === affected ? broken(fixtures.get(url)) : Response.json(fixtures.get(url)));
    assert.equal(result.passed, false);
    assert.equal(result.rows.filter(row => row.result !== 'matches').length, 1);
    assert.doesNotMatch(JSON.stringify(result), /private/);
  });
}
