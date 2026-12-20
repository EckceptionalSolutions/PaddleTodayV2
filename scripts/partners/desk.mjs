import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { migration, openStore } from './store.mjs';

const home = resolve(
  process.env.PARTNER_DIR || join(process.env.LOCALAPPDATA || homedir(), 'PaddleToday', 'Partners'),
);
const root = fileURLToPath(new URL('./', import.meta.url));
const host = '127.0.0.1:47831';
const address = 'http://' + host;
const file = (dir, name) => readFile(join(dir, name), 'utf8');
const optional = async (dir, name, fallback) =>
  file(dir, name).catch((e) => {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  });

export function handler(db, key, dir = home) {
  return async (req, res) => {
    const reply = (code, body, type = 'application/json') => {
      res.writeHead(code, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
      });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    try {
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== address))
        return reply(403, { error: 'Local access only' });
      const path = req.url;
      if (req.method === 'GET') {
        const asset = new Map([
          ['/', ['index.html', 'text/html']],
          ['/desk.css', ['desk.css', 'text/css']],
          ['/client.js', ['client.js', 'text/javascript']],
        ]).get(path);
        if (asset) return reply(200, await file(root, asset[0]), asset[1] + '; charset=utf-8');
      }
      if (req.headers.authorization !== 'Bearer ' + key)
        return reply(401, { error: 'Open the private dashboard shortcut on this computer.' });
      if (req.method === 'GET' && path === '/partners') return reply(200, db.list());
      if (req.method === 'GET' && /^\/history\/[a-z0-9-]+$/.test(path))
        return reply(200, db.history(path.slice(9)));
      if (req.method === 'GET' && /^\/cards\/[a-z0-9-]+\.png$/.test(path))
        return reply(200, await readFile(join(dir, path.slice(1))), 'image/png');
      if (
        req.method === 'POST' &&
        path === '/review' &&
        req.headers.origin === address &&
        req.headers['content-type'] === 'application/json'
      ) {
        let body = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 48000) return reply(413, { error: 'Review too long' });
        }
        try {
          db.update(JSON.parse(body));
        } catch (e) {
          return reply(409, { error: e.message });
        }
        return reply(200, { ok: true });
      }
      reply(404, { error: 'Not found' });
    } catch {
      reply(500, { error: 'Could not load this resource.' });
    }
  };
}

async function main(command) {
  await mkdir(home, { recursive: true, mode: 0o700 });
  const db = openStore(join(home, 'partners.sqlite'));
  if (command === 'refresh') {
    const { discover } = await import('./discover.mjs');
    const contacts = resolve(process.env.PARTNER_LOG || '.local/operations/outreach/contact-log.md');
    const legacy = migration(await readFile(contacts, 'utf8'));
    const profiles = JSON.parse(await optional(home, 'research.json', '{}'));
    const leads = await discover(join(home, 'cards'));
    if (!leads.length) throw Error('No prospects discovered. Previous records retained.');
    const extra = JSON.parse(await optional(home, 'leads.json', '[]'));
    for (const { tag, name, state, url, directory } of extra) {
      if (!/^[a-z0-9-]{1,64}$/.test(tag) || !directory || !name || !url.startsWith('https://'))
        throw Error('Invalid research lead');
      if (!leads.some((l) => l.tag === tag)) leads.push({ tag, name, state, url, directory, routes: [] });
    }
    db.sync(leads, legacy, profiles);
    console.log('Updated', db.list().length, 'organizations');
    db.close();
    return;
  }
  if (command !== 'serve') throw Error('Choose refresh or serve');
  let key = await optional(home, 'key', '');
  if (!key) {
    key = randomBytes(32).toString('hex');
    await writeFile(join(home, 'key'), key, { flag: 'wx', mode: 0o600 });
  }
  // The fragment is local to the browser and is removed on first load.
  const launcher =
    '<meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Open PaddleToday Partners</title><script>location.replace("' +
    address +
    '/#' +
    key +
    '")</script>';
  await writeFile(join(home, 'Open Partners.html'), launcher, { mode: 0o600 });
  createServer(handler(db, key)).listen(47831, '127.0.0.1', () =>
    console.log('Open', join(home, 'Open Partners.html')),
  );
}
if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) await main(process.argv[2]);
