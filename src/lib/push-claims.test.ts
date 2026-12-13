import { createHash } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { claimPushRoutes } from './push-claims';

const at = new Date('2026-12-09T17:10:00Z');
const device = 'fixture-device-A';
const routes = ['private-creek', 'private-river'];
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

// Emulate the conditional writes of the private container. Each imported
// worker gets its own process lock, so only storage can decide the winner.
function container() {
  vi.stubEnv('RIVER_ALERTS_CONTAINER_SAS_URL', 'https://storage.invalid/private');
  vi.stubEnv('RIVER_ALERTS_BLOB_PREFIX', 'alerts');
  vi.stubEnv('ALERTS_SIGNING_SECRET', 'fixture-key');
  const state = { body: '', version: 0, conflicts: 0, missingTag: false, loseAck: false, writes: 0 };
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    expect(String(url)).toMatch(/^https:\/\/storage.invalid\/private\/alerts\/push-coordination\/[0-9a-f]{2}\.json/);
    const tag = '"' + state.version + '"';
    if (init.method === 'GET') {
      if (!state.body) return new Response(null, { status: 404, headers: { 'x-ms-error-code': 'BlobNotFound' } });
      return new Response(state.body, { headers: state.missingTag ? {} : { etag: tag } });
    }
    expect(init.method).toBe('PUT');
    const headers = new Headers(init.headers);
    if (state.body ? headers.get('if-match') !== tag : headers.get('if-none-match') !== '*') {
      state.conflicts++;
      return state.body && headers.get('if-none-match') === '*'
        ? new Response(null, { status: 409, headers: { 'x-ms-error-code': 'BlobAlreadyExists' } })
        : new Response(null, { status: 412 });
    }
    state.body = String(init.body);
    state.version++;
    state.writes++;
    if (state.loseAck) throw new Error('Ambiguous write');
    return new Response(null, { status: 201 });
  });
  vi.stubGlobal('fetch', fetch);
  return state;
}

it('admits one overlapping route set under concurrent create and update conflicts', async () => {
  const state = container();
  vi.resetModules();
  const other = await import('./push-claims');
  for (const round of [1, 2]) {
    const results = await Promise.all([claimPushRoutes(device, routes, at),
      other.claimPushRoutes(device, [routes[1]], at)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(state.conflicts).toBe(round);
    const winner = results.find(Boolean)!;
    expect(await winner.current()).toBe(true);
    expect(state.body).not.toMatch(/fixture|private-|river|creek/);
    await winner.release();
    expect(JSON.parse(state.body)).toEqual({ claims: [] });
  }
});

it('never partly reserves a list or blocks other routes and devices sharing a shard', async () => {
  const state = container();
  const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 2);
  let token = 'other';
  for (let i = 0; hash(token) !== hash(device); i++) token = 'other' + i;
  const first = await claimPushRoutes(' ' + device, [routes[1]], at);
  expect(await claimPushRoutes(device, routes, at)).toBeNull();
  expect(state.writes).toBe(1);
  const second = await claimPushRoutes(device, [routes[0]], at);
  const third = await claimPushRoutes(token, routes, at);
  await first!.release();
  expect(await second!.current()).toBe(true);
  expect(await third!.current()).toBe(true);
  expect(JSON.parse(state.body).claims).toHaveLength(2);
});

it('retains a lost acknowledgement, allows recovery after expiry and fences stale release', async () => {
  const state = container();
  state.loseAck = true;
  // A transport retry may resolve the committed write via a 412 and reread.
  const old = await claimPushRoutes(device, routes, at).catch(() => null);
  expect(state.writes).toBe(1);
  state.loseAck = false;
  expect(await claimPushRoutes(device, routes, new Date(+at + 119_999))).toBeNull();
  const next = await claimPushRoutes(device, routes, new Date(+at + 120_000));
  expect(next).not.toBeNull();
  if (old) {
    expect(await old.current()).toBe(false);
    await old.release();
  }
  expect(await next!.current()).toBe(true);
});

it('cannot release a replacement after an abandoned claim expires', async () => {
  container();
  const old = (await claimPushRoutes(device, routes, at))!;
  const next = (await claimPushRoutes(device, routes, new Date(+at + 120_000)))!;
  expect(await old.current()).toBe(false);
  await old.release();
  expect(await next.current()).toBe(true);
});

it('refuses a missing version, altered evidence and a different signing key', async () => {
  const state = container();
  const original = await claimPushRoutes(device, routes, at);
  state.missingTag = true;
  await expect(original!.current()).rejects.toThrow('Unverifiable');
  state.missingTag = false;
  const body = state.body;
  state.body = body.replace(/[a-f0-9]{64}/, 'f'.repeat(64));
  await expect(claimPushRoutes(device, routes, at)).rejects.toThrow('Unverifiable');
  const changed = JSON.parse(body);
  changed.claims[0].until = +at - 1;
  state.body = JSON.stringify(changed);
  await expect(claimPushRoutes(device, routes, at)).rejects.toThrow('Unverifiable');
  state.body = body;
  vi.stubEnv('ALERTS_SIGNING_SECRET', 'different');
  await expect(claimPushRoutes(device, routes, at)).rejects.toThrow('Unverifiable');
  expect(state.writes).toBe(1);
});
