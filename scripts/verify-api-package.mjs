import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, realpath, writeFile, rm, readdir } from 'node:fs/promises';
import { resolve, join, sep, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';

const directory = await realpath(resolve(process.argv[2] ?? 'deploy-package'));
const manifest = JSON.parse(await readFile(join(directory, 'api-package-manifest.json'), 'utf8'));
const requirePackage = createRequire(join(directory, 'package.json'));
for (const name of Object.keys(manifest.dependencies)) {
  const entry = await realpath(requirePackage.resolve(name));
  assert(entry.startsWith(join(directory, 'node_modules') + sep), `${name} must resolve inside the installed package`);
}
assert(!manifest.sourceInputs.some(path => /\.test\.|generated\/route-access-registry\.json/.test(path)), 'Tests and audit registry must be excluded');
const sharp = requirePackage('sharp');
const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#269db2' } }).jpeg().toBuffer();
assert(image.length > 0, 'Packaged native image processing must work');
const fixture = await mkdtemp(join(tmpdir(), 'paddle-api-verify-'));
let child;
const checks = ['isolated dependency resolution', 'native JPEG processing'];
for (const resource of manifest.resources) {
  const original = JSON.parse(await readFile(resource.source, 'utf8'));
  const bytes = await readFile(join(directory, resource.path));
  assert.equal(bytes.length, resource.packagedBytes);
  assert.deepEqual(JSON.parse(gunzipSync(bytes).toString('utf8')), original, resource.source);
}
checks.push('all packaged operations records match source JSON');
const staticSource = resolve(process.argv[3] ?? 'dist');
const compression = JSON.parse(await readFile(join(directory, 'dist/.static-compression.json'), 'utf8'));
let staticFilesVerified = 0;
async function verifyStatic(parent, prefix = '') {
  for (const entry of await readdir(parent, { withFileTypes: true })) {
    const path = prefix + entry.name;
    if (entry.isDirectory()) await verifyStatic(join(parent, entry.name), path + '/');
    else if (entry.isFile()) {
      const original = await readFile(join(parent, entry.name));
      const encoded = compression[path + '.gz'];
      const packaged = await readFile(join(directory, 'dist', path + (encoded ? '.gz' : '')));
      assert((encoded ? gunzipSync(packaged) : packaged).equals(original), `Static resource changed: ${path}`);
      if (encoded) assert.equal(encoded.sourceBytes, original.length, path);
      staticFilesVerified++;
    }
  }
}
await verifyStatic(staticSource);
assert.equal(staticFilesVerified, manifest.staticSource.files);
checks.push(`all ${staticFilesVerified} static resources match original bytes`);
try {
  // This hook blocks all external calls. Runtime snapshot and admin resource checks remain local.
  const hook = join(fixture, 'network-policy.mjs');
  await writeFile(hook, "globalThis.fetch = async () => { throw new Error('External requests disabled in package verification'); };\n");
  // Build synthetic, unavailable-condition responses using the current source
  // models. An unversioned historical snapshot must not bypass applicability
  // guards or cause this network-isolated runtime check to calculate live data.
  const synthetic = await promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/api-verification-fixture.ts'], {
    cwd: await realpath(process.cwd()), windowsHide: true, maxBuffer: 16 * 1024 * 1024,
  });
  const summary = JSON.parse(synthetic.stdout);
  await mkdir(join(fixture, 'river-snapshots'), { recursive: true });
  await writeFile(join(fixture, 'river-snapshots/summary.json'), JSON.stringify(summary));
  const reserver = createServer();
  await new Promise(resolve => reserver.listen(0, '127.0.0.1', resolve));
  const port = reserver.address().port;
  await new Promise(resolve => reserver.close(resolve));
  const env = Object.fromEntries(['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE'].filter(name => process.env[name]).map(name => [name, process.env[name]]));
  Object.assign(env, { NODE_ENV: 'development', CANOE_API_HOST: '127.0.0.1', TRIP_MAINTENANCE_ENABLED: '0', RIVER_SNAPSHOT_DIR: fixture,
    PADDLETODAY_ADMIN_PASSWORD: 'isolated-package-check', PADDLETODAY_ADMIN_SESSION_SECRET: 'isolated-package-signature' });
  child = spawn(process.execPath, ['--import', pathToFileURL(hook).href, manifest.entry, '--static', 'dist', '--port', String(port)], { cwd: directory, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', value => { output += value; }); child.stderr.on('data', value => { output += value; });
  const url = path => `http://127.0.0.1:${port}${path}`;
  const deadline = Date.now() + 60000;
  while (true) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Packaged runtime exited: ${output.slice(-2000)}`);
    try { if ((await fetch(url('/api/health'), { signal: AbortSignal.timeout(1000) })).ok) break; } catch { /* Wait for this owned child. */ }
    if (Date.now() > deadline) throw new Error(`Packaged runtime did not start: ${output.slice(-2000)}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  async function json(path, init = {}) {
    const response = await fetch(url(path), { ...init, signal: AbortSignal.timeout(10000) });
    assert.equal(response.status, 200, `${path} failed`);
    const payload = await response.json();
    assert.equal(response.headers.get('x-request-id'), payload.requestId);
    checks.push(path); return { payload, response };
  }
  const readiness = (await json('/api/health/ready')).payload;
  assert.equal(readiness.ok, true);
  assert.equal(readiness.buildRevision, manifest.buildRevision, 'Readiness must identify the compiled package revision');
  assert.equal((await json('/api/health')).payload.buildRevision, manifest.buildRevision, 'Health must identify the compiled package revision');
  const board = (await json('/api/rivers/summary.json')).payload;
  await json('/api/weekend/summary.json');
  const catalog = (await json('/api/rivers/catalog.json')).payload;
  const route = board.rivers.find(item => item.river.slug === 'rum-river-wayside-milaca') ?? board.rivers[0];
  assert(route && catalog.rivers.some(item => item.river.slug === route.river.slug));
  const slug = encodeURIComponent(route.river.slug);
  await json(`/api/rivers/${slug}.json?snapshot_check=1`);
  const geometry = (await json(`/api/rivers/${slug}/geometry.json`)).payload;
  assert(Array.isArray(geometry.geometry.coordinates));
  const preview = (await json(`/api/rivers/${slug}/preview-photo.json`)).payload.photo;
  if (preview.src.startsWith('/')) {
    const photo = await fetch(url(preview.src), { signal: AbortSignal.timeout(10000) });
    assert.equal(photo.status, 200); assert((await photo.arrayBuffer()).byteLength > 0); checks.push('local preview image delivery');
  }
  for (const path of ['/', '/404.html', `/rivers/${slug}/`, '/weekend/', '/admin/login/']) {
    const response = await fetch(url(path)); assert.equal(response.status, 200, path); assert((await response.text()).includes('<html')); checks.push(path);
  }
  const trip = await fetch(url(`/api/rivers/${slug}/trip.gpx`));
  assert.equal(trip.status, 200); assert((await trip.text()).includes('<gpx')); checks.push('GPX export');
  const calendar = await fetch(url(`/api/rivers/${slug}/trip.ics?start=2026-10-06T14:00:00Z&end=2026-10-06T18:00:00Z`));
  assert.equal(calendar.status, 200); assert((await calendar.text()).includes('BEGIN:VCALENDAR')); checks.push('calendar export');
  for (const path of ['/admin/', '/admin/operations/', '/admin/operations/index.html', '/admin/operations/index.html.gz']) {
    const guest = await fetch(url(path), { redirect: 'manual' });
    assert.equal(guest.status, 302, path);
    assert.match(guest.headers.get('location'), /^\/admin\/login\//);
    assert.match(guest.headers.get('cache-control'), /private, no-store/);
  }
  const guestCoverage = await fetch(url('/api/admin/route-coverage'));
  assert.equal(guestCoverage.status, 401);
  assert.match(guestCoverage.headers.get('cache-control'), /private, no-store/);
  const login = await json('/api/admin/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: env.PADDLETODAY_ADMIN_PASSWORD }) });
  const cookie = login.response.headers.get('set-cookie').split(';')[0];
  const operations = await fetch(url('/admin/operations/'), { headers: { cookie }, redirect: 'manual' });
  assert.equal(operations.status, 200);
  assert.match(operations.headers.get('cache-control'), /private, no-store/);
  const html = await operations.text();
  assert.ok(html.includes('data-dashboard-template') && !html.includes('data-catalog'));
  const coverage = await json('/api/admin/route-coverage', { headers: { cookie } });
  assert.match(coverage.response.headers.get('cache-control'), /private, no-store/);
  assert.ok(coverage.payload.rows.some(row => row.slug === route.river.slug));
  const admin = (await json('/api/admin/operations', { headers: { cookie } })).payload;
  assert(Array.isArray(admin.snapshot.states), 'Dynamic admin operations data must load');
  assert.equal((await fetch(url('/api/trips'))).status, 401); checks.push('private trips require authentication');
  console.log(JSON.stringify({ verified: true, buildRevision: manifest.buildRevision, node: process.version, compiledBytes: manifest.compiledBytes, checks, externalNetwork: 'disabled' }, null, 2));
} finally {
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill(); await new Promise(resolve => child.once('exit', resolve));
  }
  // Delete only the explicitly created verification fixture, never the deploy package or repository.
  const target = resolve(fixture);
  assert(target.startsWith(resolve(tmpdir()) + sep) && basename(target).startsWith('paddle-api-verify-'));
  await rm(target, { recursive: true, force: true });
}
