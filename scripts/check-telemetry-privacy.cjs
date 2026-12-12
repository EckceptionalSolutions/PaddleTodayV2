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
const cases = [
  '/explore/?searchVersion=1&scope=nearby&distance=50&lat=46.781234&lng=-92.123456&place=Duluth',
  '/rivers/' + slug + '/?start=2026-12-12T09:00&end=2026-12-12T14:00&timeZone=America/Chicago&' + ref,
  '/?' + ref.replace('sample-club', 'private-secret-941'),
  '/?' + ref.replace(slug, 'private-secret-941'),
  '/trips/?guest=1',
];

(async () => {
  const browser = await chromium.launch();
  try {
    for (const input of cases) {
      const page = await browser.newPage({ serviceWorkers: 'block' });
      const posts = [];
      const pathName = new URL(input, origin).pathname;
      await page.route('**/*', async route => {
        const req = route.request(), u = new URL(req.url());
        if (u.hostname === 'gateway.umami.is') {
          if (req.method() === 'POST') posts.push({ body: req.postDataJSON(), referer: req.headers().referer });
          return route.fulfill({ json: {}, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
        }
        if (u.href === 'https://cloud.umami.is/script.js') return route.fulfill({ body: script, contentType: 'application/javascript' });
        if (u.origin !== origin || req.method() !== 'GET') return route.abort();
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
          a.dataset.analyticsEvent = 'Open route directions';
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
        assert.ok(posts.some(({ body }) => body.payload.name === 'Open route directions'));
        assert.ok(posts.some(({ body }) => !body.payload.name && body.payload.url === pathName));
        if (input.includes('utm_source=private-secret-941')) {
          const referral = posts.find(({ body }) => body.payload.name === 'Route card referral')?.body.payload.data;
          assert.equal(referral?.embed_partner, 'unattributed');
        } else if (input.includes('utm_content=private-secret-941')) {
          assert.ok(!posts.some(({ body }) => body.payload.name === 'Route card referral'));
        } else if (input.includes(ref)) {
          const referral = posts.find(({ body }) => body.payload.name === 'Route card referral')?.body.payload.data;
          assert.equal(referral?.embed_partner, 'sample-club');
          assert.equal(referral?.embed_route, slug);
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
