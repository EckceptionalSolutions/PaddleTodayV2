import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { ServerResponse } from 'node:http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getRiverAlertById } from '../../lib/alerts';
import * as snapshots from '../../lib/river-snapshots';
import type { ApiRequest } from '../http';
import { handleRiverAlertCreate, handleRiverAlertUnsubscribe } from './alerts';

let directory: string;
let call = 0;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'pt-phone-alerts-'));
  vi.stubEnv('RIVER_ALERTS_CONTAINER_SAS_URL', undefined);
  vi.stubEnv('RIVER_ALERTS_REQUIRE_ROSTER', undefined);
  vi.stubEnv('RIVER_ALERTS_DIR', directory);
  vi.spyOn(snapshots, 'getStoredRiverDetailSnapshot').mockResolvedValue(null);
  vi.stubEnv('ALERTS_SIGNING_SECRET', 'test-only');
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});


const input = { riverSlug: 'cannon-river-welch', threshold: 'good', deliveryMethod: 'push', expoPushToken: 'ExponentPushToken[test-only]' };
async function post(body: object, handler = handleRiverAlertCreate) {
  const request = Object.assign(Readable.from([JSON.stringify(body)]), {
    headers: {}, socket: { remoteAddress: 'phone-test-' + ++call },
  }) as unknown as ApiRequest;
  const writeHead = vi.fn(), end = vi.fn();
  await handler(request, { writeHead, end } as unknown as ServerResponse, 'test', true);
  expect(writeHead.mock.calls[0][1]['cache-control']).toBe('no-store');
  return { status: writeHead.mock.calls[0][0], ...JSON.parse(end.mock.calls[0][0].toString()) };
}

it('confirms a phone opt-out independently of other thresholds and protects a subsequent registration', async () => {
  const { alert } = await post(input);
  expect(alert.managementToken).toEqual(expect.any(String));
  const strong = await post({ ...input, threshold: 'strong' });
  expect((await post(input)).alert.managementToken).toBeUndefined();
  const permission = { alertId: alert.id, token: alert.managementToken };
  expect((await post(permission, handleRiverAlertUnsubscribe)).unsubscribed).toBe(true);
  expect((await post(permission, handleRiverAlertUnsubscribe)).alreadyInactive).toBe(true);
  expect((await getRiverAlertById(strong.alert.id))?.isActive).toBe(true);
  expect((await post(input)).reactivated).toBe(true);
  expect((await post(permission, handleRiverAlertUnsubscribe)).status).toBe(401);
  expect((await getRiverAlertById(alert.id))?.isActive).toBe(true);
});

it('keeps email unsubscribe permissions out of the mobile create response', async () => {
  const result = await post({ riverSlug: input.riverSlug, threshold: 'good', email: 'qa@example.test' });
  expect(result.alert.deliveryMethod).toBe('email');
  expect(result.alert.managementToken).toBeUndefined();
});
