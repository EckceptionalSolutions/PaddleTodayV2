import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { ServerResponse } from 'node:http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { listAreaNotificationSubscriptions } from '../../lib/area-notifications';
import type { ApiRequest } from '../http';
import { handleAreaNotificationCreate, handleAreaNotificationPatch } from './area-notifications';

let directory: string;
let call = 0;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'pt-nearby-input-'));
  vi.stubEnv('RIVER_ALERTS_CONTAINER_SAS_URL', undefined);
  vi.stubEnv('RIVER_ALERTS_REQUIRE_ROSTER', undefined);
  vi.stubEnv('RIVER_ALERTS_DIR', directory);
  vi.stubEnv('AREA_NOTIFICATIONS_ENABLED', 'true');
  vi.stubEnv('ALERTS_SIGNING_SECRET', 'test-only');
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

const input = { latitude: 44.95, longitude: -93.1, locationLabel: 'City', timeZone: 'America/Chicago',
  expoPushToken: 'ExponentPushToken[first]' };
type Subscription = { id: string; managementToken: string };
async function submit(fields: object, target?: Subscription) {
  const body = target ? { managementToken: target.managementToken, ...fields } : { ...input, ...fields };
  const request = Object.assign(Readable.from([JSON.stringify(body)]), {
    headers: {}, socket: { remoteAddress: 'nearby-' + ++call },
  }) as unknown as ApiRequest;
  const writeHead = vi.fn(), end = vi.fn();
  const response = { writeHead, end } as unknown as ServerResponse;
  if (target) await handleAreaNotificationPatch(request, response, 'test', true, target.id);
  else await handleAreaNotificationCreate(request, response, 'test', true);
  expect(writeHead.mock.calls[0][1]['cache-control']).toBe('no-store');
  return { status: writeHead.mock.calls[0][0], ...JSON.parse(end.mock.calls[0][0].toString()) };
}

it.each([
  { todayEnabled: 'false' }, { weekendEnabled: 0 }, { todayEnabled: null },
  { latitude: null }, { longitude: 'west' }, { maxTravelMinutes: null },
  { maxTravelMinutes: 361 }, { timeZone: 'Not/AZone' }, { expoPushToken: {} }, { locationLabel: [] }, { expoPushToken: 'a'.repeat(321) }, { isActive: 'false' },
])('rejects invalid settings on both paths without changing the roster %j', async invalid => {
  const { subscription } = await submit({ todayEnabled: false, weekendEnabled: false });
  await submit({ expoPushToken: 'ExponentPushToken[other]' });
  const before = await listAreaNotificationSubscriptions();
  const patch = await submit({ weekendEnabled: true, ...invalid }, subscription);
  await expect(listAreaNotificationSubscriptions()).resolves.toEqual(before);
  expect(patch).toMatchObject({ status: 400, error: 'invalid_subscription' });
  expect(await submit(invalid)).toMatchObject({ status: 400, error: 'invalid_subscription' });
  expect(await listAreaNotificationSubscriptions()).toEqual(before);
  expect(await submit({ isActive: false }, subscription)).toMatchObject({ status: 200, subscription: { isActive: false } });
});

it('keeps defaults and explicit opt-outs, never reactivating from a string', async () => {
  const { subscription } = await submit({});
  expect(subscription).toMatchObject({ todayEnabled: true, weekendEnabled: true, maxTravelMinutes: 120 });
  expect(await submit({ isActive: false, todayEnabled: false, weekendEnabled: false }, subscription))
    .toMatchObject({ status: 200, subscription: { isActive: false, todayEnabled: false, weekendEnabled: false } });
  expect(await submit({ isActive: 'false' }, subscription)).toMatchObject({ status: 400 });
  expect(await listAreaNotificationSubscriptions({ activeOnly: true })).toEqual([]);
  expect(await submit({ isActive: true, latitude: 0, longitude: 0, maxTravelMinutes: 30 }, subscription))
    .toMatchObject({ status: 200, subscription: { isActive: true, todayEnabled: false, weekendEnabled: false } });
});

it('rejects a destination collision atomically and still allows a new device', async () => {
  const { subscription } = await submit({});
  const token = 'ExponentPushToken[other]';
  await submit({ expoPushToken: token });
  const before = await listAreaNotificationSubscriptions();
  const result = await submit({ expoPushToken: ' ' + token, weekendEnabled: false }, subscription);
  expect(result).toMatchObject({ status: 409, error: 'subscription_conflict' });
  expect(JSON.stringify(result)).not.toContain(token);
  expect(await listAreaNotificationSubscriptions()).toEqual(before);
  expect(await submit({ expoPushToken: 'ExponentPushToken[new]' }, subscription)).toMatchObject({ status: 200 });
  expect((await listAreaNotificationSubscriptions()).find(row => row.id === subscription.id)?.registration).toBeTruthy();
});
