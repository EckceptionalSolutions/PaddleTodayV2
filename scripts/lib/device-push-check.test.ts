import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runDeviceCheck } from './device-push-check';

const token = 'ExponentPushToken[one-test-device]';
const now = new Date('2026-12-12T10:30:00Z');
let directory: string;
const post = vi.fn<typeof fetch>();
function run(args: string[] = [], minutes = 0, device = token) {
  return runDeviceCheck(args, {
    directory, token: device, validRoute: slug => slug === 'test-route',
    now: new Date(+now + minutes * 60_000), fetchImpl: post,
  });
}
async function preview() {
  const result = await run(['--slug=test-route']);
  if (!('id' in result)) throw Error('Expected a private preview');
  return result.id;
}
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'pt-push-'));
  post.mockReset();
});
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

it('never uses the live subscriber store or sends on a preview', async () => {
  const result = await run(['--slug=test-route', '--dry-run', '--threshold=strong'], 0, '');
  expect(result).toMatchObject({ status: 'preview', url: '/river/test-route' });
  expect(await readdir(directory)).toEqual([]);
  await expect(run(['--slug=test-route', '--token=' + token])).rejects.toThrow();
  await expect(run(['--slug=test-route', '--dry-run=false'])).rejects.toThrow();
  await expect(run(['--slug=other'])).rejects.toThrow();
  await expect(run(['--slug=test-route'], 0, token + ',' + token)).rejects.toThrow();
  expect(post).not.toHaveBeenCalled();
});

it('refuses an expired preview, a changed device, combined operations and malformed IDs', async () => {
  const id = await preview();
  const send = '--send-test=' + id;
  await expect(run([send], 15)).rejects.toThrow();
  await expect(run([send], -1)).rejects.toThrow();
  await expect(run([send], 1, 'ExpoPushToken[another]')).rejects.toThrow();
  await expect(run([send], 1, '')).rejects.toThrow();
  await expect(run([send, '--dry-run'])).rejects.toThrow();
  await expect(run([send, '--slug=test-route'])).rejects.toThrow();
  await expect(run(['--receipt=../../test'])).rejects.toThrow();
  await expect(run(['--receipt=' + id])).rejects.toThrow();
  expect(post).not.toHaveBeenCalled();
});

it('rejects a dry-run flag consumed by npm before claiming the preview', async () => {
  const id = await preview();
  vi.stubEnv('npm_config_dry_run', 'true');
  try {
    await expect(run(['--send-test=' + id])).rejects.toThrow(/dry.run/i);
    expect(await readdir(directory)).toEqual([id + '.preview']);
    expect(post).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});

it('makes one synthetic handoff and keeps presentation unknown after a successful receipt', async () => {
  const id = await preview();
  const send = '--send-test=' + id;
  const receipt = '--receipt=' + id;
  post.mockResolvedValueOnce(Response.json({ data: { status: 'ok', id: 'private-ticket' } }));
  const pair = await Promise.allSettled([run([send]), run([send])]);
  expect(pair.filter(item => item.status === 'fulfilled')).toEqual([
    { status: 'fulfilled', value: { id, status: 'ticket_accepted', devicePresentation: null } },
  ]);
  expect(post).toHaveBeenCalledTimes(1);
  const payload = JSON.parse(String(post.mock.calls[0][1]?.body));
  expect(payload).toMatchObject({ to: token, data: { url: '/river/test-route' }, expiration: +now / 1000 + 120 });
  expect(payload.title).toMatch(/test/i);
  expect(payload.body).not.toMatch(/good|strong|paddle today/i);
  expect(JSON.stringify(pair)).not.toMatch(/private-ticket|one-test-device/);
  expect(await run([receipt], 14, '')).toMatchObject({ status: 'pending' });
  expect(post).toHaveBeenCalledTimes(1);
  post.mockResolvedValueOnce(Response.json({ data: { 'private-ticket': { status: 'ok' } } }));
  expect(await run([receipt], 16, '')).toEqual({ id, status: 'provider_confirmed', devicePresentation: null });
  expect(String(post.mock.calls[1][0])).toMatch(/getReceipts$/);
  for (const file of await readdir(directory)) {
    expect(await readFile(join(directory, file), 'utf8')).not.toContain(token);
  }
  expect(await run([receipt], 24 * 60 + 1, '')).toMatchObject({ status: 'provider_confirmed' });
  expect(post).toHaveBeenCalledTimes(2);
});

it.each(['loss', 'conflict', 'configuration', 'rate_limit'])('makes no automatic retry after %s', async mode => {
  const send = '--send-test=' + await preview();
  if (mode === 'loss') post.mockRejectedValueOnce(new Error(token));
  else if (mode === 'rate_limit') post.mockResolvedValueOnce(new Response(null, { status: 429 }));
  else post.mockResolvedValueOnce(Response.json({ data: {
    status: 'error', message: 'Unable to retrieve the FCM server key ' + token,
    id: mode === 'conflict' ? 'private-ticket' : undefined,
  } }));
  const outcome = await run([send]);
  expect(outcome.status).toBe(mode === 'configuration' ? 'configuration_failure' : mode === 'rate_limit' ? 'rate_limited' : 'unknown');
  expect(JSON.stringify(outcome)).not.toContain(token);
  await expect(run([send])).rejects.toThrow();
  expect(post).toHaveBeenCalledTimes(1);
});
