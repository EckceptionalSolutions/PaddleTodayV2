// Explicit public preflight only. Keep the build and test suite offline.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const sites = [
  ['paddletoday.com', 'public'],
  ['paddletoday-9933a.firebaseapp.com', 'firebase-auth-hosting'],
];
const relation = 'delegate_permission/common.handle_all_urls';

function googleMatches(body, site, links) {
  const expected = links.find(item => item.relation.includes(relation))?.target;
  const fingerprints = expected?.sha256_cert_fingerprints;
  const rows = body?.statements;
  return Boolean(fingerprints?.length && Array.isArray(rows)
    && rows.every(row => [site, site + '.'].includes(row.source?.web?.site)
      && row.relation === relation && row.target?.androidApp?.packageName === expected.package_name)
    && isDeepStrictEqual(rows.map(row => row.target.androidApp.certificate?.sha256Fingerprint).sort(),
      [...fingerprints].sort()));
}

async function inspect(host, source, url, matches, request) {
  const row = { host, source };
  try {
    const response = await request(url, {
      redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(15_000),
    });
    const { status, headers } = response;
    row.status = status;
    // Avoid printing provider bodies, arbitrary error text or redirect locations.
    const date = Date.parse(headers.get('date'));
    if (Number.isFinite(date)) row.date = new Date(date).toISOString();
    const age = headers.get('age');
    if (/^\d+$/.test(age)) row.ageSeconds = Number(age);
    const upstream = headers.get('apple-failure-reason')?.match(/\b([45]\d\d)\b/);
    if (upstream) row.upstream = Number(upstream[1]);
    if (status !== 200 || headers.has('apple-failure-reason')) return { ...row, result: 'HTTP failure' };
    if (!/^application\/json(?:\s*;|$)/i.test(headers.get('content-type'))) return { ...row, result: 'wrong type' };
    const body = await response.json();
    return { ...row, result: matches(body) ? 'matches' : 'unexpected data' };
  } catch {
    return { ...row, result: row.status ? 'unreadable response' : 'request failed' };
  }
}

export async function checkMobileLinks(request = fetch) {
  const checks = [];
  for (const [host, folder] of sites) {
    const site = 'https://' + host;
    const read = file => JSON.parse(readFileSync(new URL('../' + folder + '/.well-known/' + file, import.meta.url), 'utf8'));
    const apple = read('apple-app-site-association');
    const android = read('assetlinks.json');
    const google = new URL('https://digitalassetlinks.googleapis.com/v1/statements:list');
    google.searchParams.set('source.web.site', site);
    google.searchParams.set('relation', relation);
    const appleMatches = body => isDeepStrictEqual(body, apple);
    checks.push(
      inspect(host, 'iOS site', site + '/.well-known/apple-app-site-association', appleMatches, request),
      inspect(host, 'Android site', site + '/.well-known/assetlinks.json', body => isDeepStrictEqual(body, android), request),
      inspect(host, 'Apple CDN', 'https://app-site-association.cdn-apple.com/a/v1/' + host, appleMatches, request),
      inspect(host, 'Google', google.href, body => googleMatches(body, site, android), request),
    );
  }
  const rows = await Promise.all(checks);
  return { passed: rows.every(row => row.result === 'matches'), rows };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { passed, rows } = await checkMobileLinks();
  console.table(rows);
  console.log('Point-in-time public responses only. Installed link handling still needs device verification.');
  if (!passed) process.exitCode = 1;
}
