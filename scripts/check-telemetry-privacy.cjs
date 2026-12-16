// node scripts/check-telemetry-privacy.cjs <built guest directory> <local tracker.js>
// No upstream fallback, including for non-analytics resources.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = fs.realpathSync(process.argv[2]);
const script = fs.readFileSync(process.argv[3]);
const origin = 'http://127.0.0.1:4391';
const slug = 'rice-creek-peltier-to-long-lake';
const marker = 'private note/secret-941';
const ref = 'utm_campaign=route-embed&utm_medium=referral&utm_source=sample-club&utm_content=' + slug;
const fixture = require('../tests/mobile-web/fixtures/route-detail.json');
const dayKey = 'paddletoday:decision-day:v1';
const cases = [
  '/rivers/' + slug + '/?utm_source=chatgpt.com&place=Duluth',
  '/explore/?searchVersion=1&scope=nearby&distance=50&lat=46.781234&lng=-92.123456&place=Duluth',
  '/rivers/' + slug + '/?start=2026-12-12T09:00&end=2026-12-12T14:00&timeZone=America/Chicago&' + ref,
  '/?' + ref.replace('sample-club', 'private-secret-941'),
  '/?' + ref.replace(slug, 'private-secret-941'),
  '/trips/?guest=1&utm_source=chatgpt.com',
];

(async () => {
  const browser = await chromium.launch();
  try {
    for (const input of cases) {
      const page = await browser.newPage({ serviceWorkers: 'block' });
      const posts = [];
      let stale = false;
      let unavailable = false;
      const today = Math.floor(Date.now() / 86400000);
      await page.addInitScript(({ key, previous }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, previous);
      }, { key: dayKey, previous: String(today - 28) });
      const pathName = new URL(input, origin).pathname;
      await page.route('**/*', async route => {
        const req = route.request(), u = new URL(req.url());
        if (u.hostname === 'gateway.umami.is') {
          if (req.method() === 'POST') posts.push({ body: req.postDataJSON(), referer: req.headers().referer });
          return route.fulfill({ json: {}, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
        }
        if (u.href === 'https://cloud.umami.is/script.js') return route.fulfill({ body: script, contentType: 'application/javascript' });
        if (u.origin !== origin || req.method() !== 'GET') return route.abort();
        if (u.pathname === '/api/rivers/' + slug + '.json') {
          if (unavailable) return route.fulfill({ status: 503, json: {} });
          const generatedAt = new Date().toISOString();
          return route.fulfill({ json: {
            ...fixture, generatedAt, snapshotStatus: stale ? 'stale' : 'fresh',
            result: { ...fixture.result, generatedAt, gauge: { ...fixture.result.gauge, observedAt: generatedAt },
              readiness: { status: 'verify', label: 'Watch', reason: 'Check conditions.' } },
          } });
        }
        const file = path.resolve(root, '.' + u.pathname, u.pathname.endsWith('/') ? 'index.html' : '');
        if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
        return route.fulfill({ status: 503, json: {} });
      });
      const encoded = encodeURIComponent(marker);
      const url = origin + input + '&custom=' + encodeURIComponent(encoded) + '#share=' + encoded;
      const response = await page.goto(url, { referer: origin + '/?place=Duluth&start=' + encoded });
      assert.equal(response.status(), 200);
      await page.waitForTimeout(1200);
      if (pathName !== '/trips/') {
        await page.evaluate(async token => {
          const a = document.createElement('a');
          a.href = '/?start=' + token;
          a.dataset.analyticsEvent = 'Open route map';
          a.dataset.analyticsLabel = token;
          a.onclick = e => e.preventDefault();
          document.body.append(a);
          a.click();
          await window.umami.track('trip_prepared', { route: token, saved: true, label: 'save', duration_ms: 42 });
          await window.umami.track('Route view', { href: token, nested: { token } });
        }, encoded);
        await page.waitForTimeout(300);
        const outcome = posts.find(({ body }) => body.payload.name === 'trip_prepared')?.body.payload;
        assert.equal(outcome?.url, '/rivers/');
        assert.deepEqual(outcome.data, {});
        assert.ok(posts.some(({ body }) => body.payload.name === 'Open route map'));
        assert.ok(posts.some(({ body }) => !body.payload.name && body.payload.url === pathName));
        const ai = posts.filter(({ body }) => body.payload.name === 'AI referral');
        if (input.includes('utm_source=chatgpt.com')) {
          assert.equal(ai.length, 1);
          assert.equal(ai[0].body.payload.url, pathName);
          assert.deepEqual(ai[0].body.payload.data, { ai_source: 'chatgpt', ai_signal: 'utm', platform: 'web' });
          assert.doesNotMatch(JSON.stringify(posts), /chatgpt\.com|utm_source/i);
        } else assert.equal(ai.length, 0);
        if (input.includes('utm_source=private-secret-941')) {
          const referral = posts.find(({ body }) => body.payload.name === 'Route card referral')?.body.payload.data;
          assert.equal(referral?.embed_partner, 'unattributed');
        } else if (input.includes('utm_content=private-secret-941')) {
          assert.ok(!posts.some(({ body }) => body.payload.name === 'Route card referral'));
        } else if (input.includes(ref)) {
          const referral = posts.find(({ body }) => body.payload.name === 'Route card referral')?.body.payload.data;
          assert.equal(referral?.embed_partner, 'sample-club');
          assert.equal(referral?.embed_route, slug);
          const count = name => posts.filter(({ body }) => body.payload.name === name).length;
          const waitFor = async name => {
            for (let i = 0; i < 50 && !count(name); i++) await page.waitForTimeout(100);
            assert.equal(count(name), 1, name);
          };
          const directions = page.locator('[data-access-putin-directions], [data-access-takeout-directions], [data-access-directions-google], [data-access-directions-apple]');
          assert.equal(await directions.count(), 4);
          const clickDirections = () => directions.evaluateAll(links => {
            // Suppress the actual map navigation after the document listener.
            for (const link of links) {
              window.addEventListener('click', event => event.preventDefault(), { once: true });
              link.click();
            }
          });
          await clickDirections();
          for (let i = 0; i < 50 && count('Open route directions') < 4; i++) await page.waitForTimeout(100);
          assert.equal(count('Open route directions'), 4);
          for (const { body: { payload } } of posts.filter(p => p.body.payload.name === 'Open route directions')) {
            assert.equal(payload.url, '/rivers/');
            assert.equal(payload.data.embed_partner, 'sample-club');
            assert.equal(payload.data.embed_route, slug);
            assert.doesNotMatch(JSON.stringify(payload), /latitude|longitude|lat=|lng=|putin|takeout|maps\.|google|apple/i);
          }
          await directions.first().evaluate(link => {
            link.addEventListener('click', event => event.preventDefault(), { once: true });
            link.click();
          });
          await waitFor('decision_viewed');
          await waitFor('decision_return_28d');
          assert.equal(await page.evaluate(key => localStorage.getItem(key), dayKey), String(today));
          const retry = page.locator('[data-detail-fetch-retry]');
          unavailable = true;
          await page.reload();
          await retry.waitFor({ timeout: 5000 });
          await retry.click({ timeout: 5000 });
          await waitFor('decision_recheck_failed');
          unavailable = false;
          await retry.click({ timeout: 5000 });
          await waitFor('decision_recheck');
          assert.equal(count('decision_viewed'), 2);
          stale = true;
          await page.reload();
          await page.waitForTimeout(1200);
          assert.equal(count('decision_viewed'), 2);
          assert.equal(count('decision_return_28d'), 1);
          stale = false;
          for (const { body: { payload } } of posts) {
            if (!payload.name?.startsWith('decision_')) continue;
            assert.equal(payload.url, '/rivers/');
            assert.deepEqual(payload.data, {});
          }
          await page.evaluate(key => {
            localStorage.removeItem(key);
            localStorage.setItem('umami.disabled', '1');
          }, dayKey);
          await clickDirections();
          await page.waitForTimeout(300);
          assert.equal(count('Open route directions'), 4);
          await page.reload();
          await page.waitForTimeout(1200);
          assert.equal(count('decision_viewed'), 2);
          assert.equal(await page.evaluate(key => localStorage.getItem(key), dayKey), String(today - 28));
          // Optional aggregate fixture for the weekly report. Never persist the intercepted requests.
          if (process.argv[4]) {
            const names = ['Open route directions', 'decision_viewed', 'decision_return_28d', 'decision_recheck', 'decision_recheck_failed'];
            fs.writeFileSync(process.argv[4], JSON.stringify(names.map(x => ({ x, y: count(x) })), null, 2));
          }
        }
      } else assert.equal(posts.length, 0);
      let wire = JSON.stringify(posts);
      for (let round = 0; round < 3; ++round) {
        assert.doesNotMatch(wire, /private|secret-941|Duluth|46\.781234|92\.123456|2026-12-12|timeZone|start=|lat=|lng=|place=|href|referrer|referer|#share/i);
        wire = decodeURIComponent(wire);
      }
      console.log(pathName, posts.length, 'intercepted events, no marker');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
