import { randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { chromium } from 'playwright';

const home = 'https://paddletoday.com/';
const safe = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function preview(x) {
  const route = x.routes.find((r) => r.slug === x.selected);
  const link = home + 'embed/routes/' + x.selected + '/?partner=' + x.tag + '&preview=1';
  if (!/^[a-z0-9-]+$/.test(x.tag) || !/^[a-z0-9-]+$/.test(x.selected) || route?.preview !== link)
    throw Error('Check the partner and selected route');
  const url = link + '&score=0';
  const lines = x.body.split('\n');
  if (lines.filter((line) => line === url).length !== 1 ||
      lines.some((line) => line.includes('/embed/routes/') && line !== url))
    throw Error('Include the conditions-only preview on its own line');
  return { route, url };
}

async function capture(browser, route, url) {
  const page = await browser.newPage({
    viewport: { width: 395, height: 1200 }, deviceScaleFactor: 2, serviceWorkers: 'block',
  });
  try {
    page.setDefaultTimeout(18000);
    await page.route('**/*', (req) => {
      const request = req.request();
      if (request.method() !== 'GET' || /analytics|collect\?|googletagmanager|clarity\.ms/.test(request.url()))
        return req.abort();
      return req.continue();
    });
    const api = page.waitForResponse((res) =>
      res.url().includes('/api/rivers/') && res.url().includes(route.slug) && res.ok()
    ).then((res) => res.json()).catch(() => null);
    const target = url + '&branding=0';
    const response = await page.goto(target, { waitUntil: 'domcontentloaded' });
    if (!response?.ok() || page.url() !== target) throw Error('Preview unavailable');
    const data = await api;
    if (data?.snapshotStatus !== 'fresh' || data.result?.river?.slug !== route.slug ||
        data.result.gauge?.sourceId !== route.station || data.result.gauge.current == null)
      throw Error('Check the live route and gauge');
    const card = page.locator('.route-embed');
    await card.locator('[data-reading-status][data-state="live"]').waitFor();
    if (await card.locator('.embed-score').isVisible() ||
        /\bscor(?:e[sd]?|ing)\b/i.test(await card.innerText()) ||
        (await card.locator('h1').innerText()).trim() !== route.river)
      throw Error('Check the score-free card title and layout');
    const { clip, date } = await card.evaluate(async (el) => {
      await document.fonts.ready;
      await el.querySelector('.embed-photo')?.decode();
      const { x, y, width } = el.getBoundingClientRect();
      // Include the water guidance, all intervening warnings and weather, up to the hourly controls.
      const bottom = Math.max(...[...el.querySelectorAll('.embed-weather-summary,.embed-weather-facts,[data-weather-risk]')]
        .map((node) => node.getBoundingClientRect().bottom));
      const date = el.querySelector('[data-conditions-date]').innerText.replace(/^\w+, /, '');
      return { clip: { x, y, width, height: Math.ceil(bottom - y + 9) }, date };
    });
    if (clip.height < 300 || !/\d{4}/.test(date)) throw Error('Incomplete card');
    const jpeg = await page.screenshot({ type: 'jpeg', quality: 85, clip, animations: 'disabled' });
    return { date, jpeg };
  } finally {
    await page.close();
  }
}

function subjectHeader(subject) {
  if (!subject.trim() || /[\r\n]/.test(subject)) throw Error('Invalid subject');
  // Keep UTF-8 characters intact across RFC 2047 encoded words.
  const words = [''];
  for (const char of subject) {
    if (Buffer.byteLength(words.at(-1) + char) > 42) words.push('');
    words[words.length - 1] += char;
  }
  return words.map((s) => '=?UTF-8?B?' + Buffer.from(s).toString('base64') + '?=').join('\r\n ');
}

function part(type, content, ...headers) {
  const encoded = Buffer.from(content).toString('base64').match(/.{1,76}/g);
  return ['Content-Type: ' + type, ...headers, 'Content-Transfer-Encoding: base64', '', ...encoded].join('\r\n');
}

export async function makeDraft(browser, x, takePhoto = capture) {
  const { route, url } = preview(x);
  if (!/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(x.recipient)) throw Error('Use one business email address');
  const subject = subjectHeader(x.subject);
  const { date, jpeg } = await takePhoto(browser, route, url);
  const id = randomUUID();
  const cid = id + '@paddletoday.com';
  const anchor = '<a href="' + safe(url) + '">';
  const paragraphs = x.body.split('\n\n').map((paragraph) => {
    const lines = paragraph.split('\n');
    const linked = lines.includes(url);
    const content = lines.map((line, i) => {
      if (line === home) return '<a href="' + home + '">PaddleToday.com</a>';
      if (line === url) return anchor + safe(lines[i - 1] || 'Preview current conditions') + '</a>';
      if (lines[i + 1] !== url) return safe(line);
    }).filter((s) => s !== undefined).join('<br>');
    const p = '<p style="margin:0 0 14px">' + content + '</p>';
    if (!linked) return p;
    return p + '<div style="margin:0 0 15px">' +
      '<div style="color:#5a6765;font:13px/20px Arial,sans-serif;margin-bottom:5px">Example preview · ' +
      safe(date) + '</div>' + anchor +
      '<img width="280" style="display:block;width:280px;max-width:100%;height:auto;border:1px solid #d8dfda;border-radius:16px;box-sizing:border-box" src="cid:' +
      cid + '" alt="' + safe(route.river) + ' example. Open current conditions."></a></div>';
  });
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"></head>' +
    '<body style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5">' +
    paragraphs.join('') + '</body></html>';
  return [
    'X-Unsent: 1', 'From: Jeff <jeff@paddletoday.com>', 'To: ' + x.recipient, 'Subject: ' + subject,
    'MIME-Version: 1.0', 'Content-Type: multipart/alternative; boundary="alt-' + id + '"', '',
    '--alt-' + id, part('text/plain; charset=utf-8', x.body.replaceAll('\n', '\r\n') + '\r\n'),
    '--alt-' + id, 'Content-Type: multipart/related; type="text/html"; boundary="rel-' + id + '"', '',
    '--rel-' + id, part('text/html; charset=utf-8', html),
    '--rel-' + id, part('image/jpeg', jpeg, 'Content-ID: <' + cid + '>', 'Content-Disposition: inline'),
    '--rel-' + id + '--', '--alt-' + id + '--', '',
  ].join('\r\n');
}

if (import.meta.main) {
  const dir = resolve(process.env.PARTNER_DIR || join(process.env.LOCALAPPDATA || homedir(), 'PaddleToday', 'Partners'));
  const key = (await readFile(join(dir, 'key'), 'utf8')).trim();
  const reviews = async () => {
    const result = await fetch('http://127.0.0.1:47831/partners', {
      headers: { Authorization: 'Bearer ' + key }, redirect: 'error',
    });
    if (!result.ok) throw Error('Open the private Partner Desk first');
    return (await result.json()).filter((x) => x.status === 'review' && !x.blockers.length);
  };
  const drafts = await reviews();
  if (!drafts.length) throw Error('No drafts ready for review');
  const browser = await chromium.launch();
  try {
    const files = [];
    for (const x of drafts) files.push([x.tag + '.eml', await makeDraft(browser, x)]);
    const current = await reviews();
    if (!drafts.every((x) => current.some((y) => y.tag === x.tag && y.revision === x.revision)))
      throw Error('Drafts changed during capture. Review them and export again.');
    const output = join(dir, 'Drafts', new Date().toISOString().replaceAll(':', '-'));
    await mkdir(output, { recursive: true });
    for (const [name, content] of files) await writeFile(join(output, name), content, { flag: 'wx' });
    console.log(files.length, 'unsent drafts for review in', output);
  } finally {
    await browser.close();
  }
}
