import * as blob from './blob-storage';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reconcileAreaNotificationPushReceipts } from './area-notification-push-receipts';
import {
  appendAreaNotificationEvent,
  createOrUpdateAreaNotificationSubscription,
  getAreaNotificationSubscription,
  listAreaNotificationEvents,
} from './area-notifications';
import { reconcileRiverAlertPushReceipts } from './alert-push-receipts';
import {
  appendRiverAlertEvent,
  createRiverThresholdAlert,
  getRiverAlertById,
  listRiverAlertEvents,
  updateRiverAlert,
} from './alerts';

let alertsDir = '';
let previousAlertsDir: string | undefined;
let previousContainerUrl: string | undefined;

beforeEach(async () => {
  alertsDir = await mkdtemp(join(tmpdir(), 'paddletoday-alert-receipts-'));
  previousAlertsDir = process.env.RIVER_ALERTS_DIR;
  previousContainerUrl = process.env.RIVER_ALERTS_CONTAINER_SAS_URL;
  process.env.RIVER_ALERTS_DIR = alertsDir;
  delete process.env.RIVER_ALERTS_CONTAINER_SAS_URL;
});

afterEach(async () => {
  if (previousAlertsDir === undefined) delete process.env.RIVER_ALERTS_DIR;
  else process.env.RIVER_ALERTS_DIR = previousAlertsDir;
  if (previousContainerUrl === undefined) delete process.env.RIVER_ALERTS_CONTAINER_SAS_URL;
  else process.env.RIVER_ALERTS_CONTAINER_SAS_URL = previousContainerUrl;
  await rm(alertsDir, { recursive: true, force: true });
});

describe.sequential('push receipt reconciliation', () => {
  const now = new Date('2026-07-26T12:30:00Z');
  const gone = { status: 'error', details: { error: 'DeviceNotRegistered' } };
  const unregistered = async () => Response.json({ data: { ticket: gone } });

  it.each(['river', 'area'])('keeps one %s event when a committed append is retried', async kind => {
    const real = blob.createJsonStorage;
    let writes = 0;
    const spy = vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
      const store = real(options);
      return { ...store, async writeJson(name, value, conditions) {
        await store.writeJson(name, value, conditions);
        if (name.endsWith('/events.json') && ++writes === 1) throw new blob.BlobPreconditionError();
      } };
    });
    try {
      if (kind === 'river') await appendAcceptedPushEvent('a', 'ticket');
      else await appendAreaTicket('ticket');
    } finally { spy.mockRestore(); }
    expect(kind === 'river' ? await listRiverAlertEvents() : await listAreaNotificationEvents()).toHaveLength(1);
    expect(writes).toBe(1);
  });

  it('protects a renewed registration when one ticket names two different events', async () => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket');
    await updateRiverAlert(alert.id, { isActive: false });
    const fresh = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket', undefined, fresh.alert.registration);
    await appendAcceptedPushEvent(alert.id, 'independent');
    const requests: string[][] = [];
    const result = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)).ids);
      return Response.json({ data: { ticket: gone, independent: { status: 'ok' } } });
    } });
    expect(result).toMatchObject({ pending: 3, missing: 2, ambiguous: 2, checked: 1, delivered: 1, failed: 0, alertsDeactivated: 0 });
    expect(requests).toEqual([['independent']]);
    expect((await getRiverAlertById(alert.id))?.isActive).toBe(true);
    const later = new Date(+now + 24 * 3600_000);
    const fetchImpl = vi.fn(unregistered);
    expect(await reconcileRiverAlertPushReceipts({ now: later, fetchImpl })).toMatchObject({ expired: 2 });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect((await listRiverAlertEvents()).map(row => row.deliveryStatus)).toEqual(['unresolved', 'unresolved', 'delivered']);
  });

  it('detects tickets shared between nearby and threshold ledgers', async () => {
    await appendAcceptedPushEvent('a', 'ticket');
    await appendAreaTicket('ticket');
    const fetchImpl = vi.fn(unregistered);
    for (const poll of [reconcileRiverAlertPushReceipts, reconcileAreaNotificationPushReceipts]) {
      expect(await poll({ now, fetchImpl })).toMatchObject({ checked: 0, missing: 1 });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each(['river', 'area'])('rechecks ticket ownership after a new %s event during lookup', async channel => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket');
    const result = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async () => {
      if (channel === 'river') await appendAcceptedPushEvent('another', 'ticket');
      else await appendAreaTicket('ticket');
      return unregistered();
    } });
    expect(result).toMatchObject({ checked: 0, missing: 1, ambiguous: 1, alertsDeactivated: 0 });
    const pending = [...await listRiverAlertEvents(), ...await listAreaNotificationEvents()];
    expect(pending.map(row => row.deliveryStatus)).toEqual(['accepted', 'accepted']);
    expect((await getRiverAlertById(alert.id))?.isActive).toBe(true);
  });

  it('counts byte-identical legacy event copies once and settles every copy', async () => {
    const real = blob.createJsonStorage;
    const spy = vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
      const store = real(options);
      return { ...store, async writeJson(name, value, conditions) {
        const { events } = value as { events: unknown[] };
        await store.writeJson(name, { events: [...events, ...events] }, conditions);
      } };
    });
    try { await appendAcceptedPushEvent('a', 'ticket'); } finally { spy.mockRestore(); }
    const stats = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async () =>
      Response.json({ data: { ticket: { status: 'ok' } } }) });
    expect(stats).toMatchObject({ pending: 1, checked: 1, delivered: 1 });
    expect((await listRiverAlertEvents()).map(row => row.deliveryStatus)).toEqual(['delivered', 'delivered']);
  });

  it.each([[['private provider error']], ['malformed']])('rejects conflicting provider errors and permits clean recovery', async errors => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket');
    const failure = reconcileRiverAlertPushReceipts({ now, fetchImpl: async () =>
      Response.json({ errors, data: { ticket: gone } }) });
    await expect(failure).rejects.toMatchObject({ category: 'response', message: 'Expo push receipt lookup failed' });
    expect((await getRiverAlertById(alert.id))?.isActive).toBe(true);
    expect((await listRiverAlertEvents())[0].deliveryStatus).toBe('accepted');
    const retry = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async () =>
      Response.json({ errors: [], data: { ticket: { status: 'ok' } } }) });
    expect(retry).toMatchObject({ delivered: 1, alertsDeactivated: 0 });
  });

  it('does not let a late failure disable the same token after a fresh opt-in', async () => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket');
    const stats = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async () => {
      await updateRiverAlert(alert.id, { isActive: false });
      const refreshed = await createPushAlert();
      expect(refreshed.reactivated).toBe(true);
      expect(refreshed.alert.id).toBe(alert.id);
      return unregistered();
    } });
    expect(stats).toMatchObject({ failed: 1, alertsDeactivated: 0 });
    expect((await getRiverAlertById(alert.id))?.isActive).toBe(true);
  });

  it('keeps the winning settlement when a stale poll finishes with a conflicting failure', async () => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket');
    const stale = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async () => {
      const first = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async () =>
        Response.json({ data: { ticket: { status: 'ok' } } }) });
      expect(first.delivered).toBe(1);
      return unregistered();
    } });
    expect(stale).toMatchObject({ checked: 0, failed: 0, alertsDeactivated: 0 });
    expect((await listRiverAlertEvents())[0].deliveryStatus).toBe('delivered');
    expect((await getRiverAlertById(alert.id))?.isActive).toBe(true);
  });

  it('keeps invalid or contradictory receipt data pending until a valid response arrives', async () => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket');
    for (const status of [undefined, 'unknown', 'ok']) {
      const stats = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async () =>
        Response.json({ data: { ticket: { ...gone, status } } }) });
      expect(stats).toMatchObject({ missing: 1, failed: 0, delivered: 0, alertsDeactivated: 0 });
    }
    expect((await listRiverAlertEvents())[0].deliveryStatus).toBe('accepted');
    const stats = await reconcileRiverAlertPushReceipts({ now, fetchImpl: unregistered });
    expect(stats).toMatchObject({ checked: 1, failed: 1, alertsDeactivated: 1 });
  });

  it.each(['river', 'area'])('resumes %s cleanup after losing the invalidation write without a second lookup', async kind => {
    const river = kind === 'river';
    const lookup = vi.fn(unregistered);
    const poll = () => river ? reconcileRiverAlertPushReceipts({ now, fetchImpl: lookup })
      : reconcileAreaNotificationPushReceipts({ now, fetchImpl: lookup });
    let active: () => Promise<boolean | undefined>;
    if (river) {
      const { alert } = await createPushAlert();
      await appendAcceptedPushEvent(alert.id, 'ticket');
      active = async () => (await getRiverAlertById(alert.id))?.isActive;
    } else {
      const { subscription } = await createOrUpdateAreaNotificationSubscription({
        latitude: 45, longitude: -93, locationLabel: 'Minneapolis', maxTravelMinutes: 120,
        timeZone: 'America/Chicago', todayEnabled: true, weekendEnabled: true, expoPushToken: 'ExponentPushToken[test]',
      });
      await appendAreaNotificationEvent({ subscriptionId: subscription.id, notificationType: 'nearby_today',
        title: '', body: '', routeSlugs: [], sentAt: '2026-07-26T12:00:00Z',
        provider: 'expo', deliveryId: 'ticket', deliveryStatus: 'accepted' });
      active = async () => (await getAreaNotificationSubscription(subscription.id))?.isActive;
    }
    const real = blob.createJsonStorage;
    const spy = vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
      const store = real(options);
      return { ...store, async writeJson(name, value, conditions) {
        if (!name.endsWith('/events.json')) throw new Error('invalidation unavailable');
        await store.writeJson(name, value, conditions);
      } };
    });
    try {
      await expect(poll()).rejects.toThrow('invalidation unavailable');
    } finally { spy.mockRestore(); }
    expect(await active()).toBe(true);
    expect(await poll()).toMatchObject(river ? { alertsDeactivated: 1 } : { subscriptionsDeactivated: 1 });
    expect(await active()).toBe(false);
    expect(await poll()).toMatchObject(river ? { alertsDeactivated: 0 } : { subscriptionsDeactivated: 0 });
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it.each(['settlement', 'registration', 'acknowledgement'])('recovers from a competing %s write', async conflict => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket');
    const real = blob.createJsonStorage;
    let raced = false;
    let eventWrites = 0;
    const spy = vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
      const store = real(options);
      return { ...store, async writeJson(name, value, conditions) {
        const ledger = name.endsWith('/events.json');
        if (ledger) eventWrites++;
        if (!raced && conflict === 'registration' && !ledger) {
          raced = true;
          const fresh = { ...alert, registration: 'reactivated' };
          await store.writeJson(name, { alerts: [fresh] }, conditions);
          throw new blob.BlobPreconditionError();
        }
        if (!raced && conflict === 'acknowledgement' && ledger && eventWrites === 2) {
          raced = true;
          throw new Error('lost acknowledgement');
        }
        await store.writeJson(name, value, conditions);
        if (!raced && conflict === 'settlement' && ledger) {
          raced = true;
          throw new blob.BlobPreconditionError();
        }
      } };
    });
    const lookup = vi.fn(unregistered);
    const poll = () => reconcileRiverAlertPushReceipts({ now, fetchImpl: lookup });
    try {
      if (conflict === 'acknowledgement') {
        await expect(poll()).rejects.toThrow('lost acknowledgement');
        await updateRiverAlert(alert.id, { isActive: true });
      } else {
        expect(await poll()).toMatchObject({ checked: conflict === 'settlement' ? 0 : 1, alertsDeactivated: 0 });
      }
      expect(raced).toBe(true);
    } finally { spy.mockRestore(); }
    const recover = conflict === 'settlement';
    expect(await poll()).toMatchObject({ checked: 0, alertsDeactivated: recover ? 1 : 0 });
    expect((await getRiverAlertById(alert.id))?.isActive).toBe(!recover);
    const [event] = await listRiverAlertEvents();
    expect(event.deliveryStatus).toBe('failed');
    expect(event.invalidationPending).toBeUndefined();
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('bounds storage writes for mixed batches and deduplicates repeated invalidations', async () => {
    const { alert } = await createPushAlert();
    for (const id of ['first', 'second', 'ok', 'missing', 'config']) await appendAcceptedPushEvent(alert.id, id);
    const real = blob.createJsonStorage;
    const writes: string[] = [];
    const spy = vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
      const store = real(options);
      return { ...store, async writeJson(name, value, conditions) {
        writes.push(name.split('/').at(-1)!);
        await store.writeJson(name, value, conditions);
      } };
    });
    try {
      const result = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async () => Response.json({ data: {
        first: gone, second: gone, ok: { status: 'ok' },
        config: { status: 'error', details: { error: 'InvalidCredentials' }, message: 'do not store this' },
      } }) });
      expect(result).toMatchObject({ checked: 4, failed: 3, configurationFailures: 1, delivered: 1, missing: 1, alertsDeactivated: 1 });
      expect(writes).toEqual(['events.json', 'alerts.json', 'events.json']);
      const events = await listRiverAlertEvents();
      expect(events.find(event => event.deliveryId === 'config')?.deliveryError).toBe('InvalidCredentials');
      expect(JSON.stringify(events)).not.toContain('do not store this');
      expect(events.find(event => event.deliveryId === 'missing')?.deliveryStatus).toBe('accepted');
    } finally { spy.mockRestore(); }
  });

  it('reports an accepted record without a usable ticket and expires it without a lookup', async () => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, '');
    const lookup = vi.fn(unregistered);
    expect(await reconcileRiverAlertPushReceipts({ now, fetchImpl: lookup })).toMatchObject({ pending: 1, missing: 1 });
    const later = new Date(+now + 24 * 3600_000);
    expect(await reconcileRiverAlertPushReceipts({ now: later, fetchImpl: lookup })).toMatchObject({ expired: 1 });
    expect(lookup).not.toHaveBeenCalled();
    expect((await listRiverAlertEvents())[0].deliveryStatus).toBe('unresolved');
  });

  it.each([429, 403, 502, 0])('redacts failed lookups (%i) and allows a later receipt', async status => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket');
    const failure = reconcileRiverAlertPushReceipts({ now, fetchImpl: async () => {
      if (!status) throw new Error('private endpoint');
      return Response.json({ errors: ['private response'] }, { status });
    } });
    await expect(failure).rejects.toMatchObject({
      category: status === 429 ? 'rate_limited' : status === 403 ? 'authorization' : status ? 'response' : 'network',
      message: 'Expo push receipt lookup failed',
    });
    expect((await listRiverAlertEvents())[0].deliveryStatus).toBe('accepted');
    const retry = await reconcileRiverAlertPushReceipts({ now, fetchImpl: async () =>
      Response.json({ data: { ticket: { status: 'ok' } } }) });
    expect(retry.delivered).toBe(1);
  });

  it('marks a successful Expo receipt delivered', async () => {
    const alert = await createPushAlert();
    await appendAcceptedPushEvent(alert.alert.id, 'ticket_ok');
    const fetchImpl = vi.fn(async () =>
      Response.json({ data: { ticket_ok: { status: 'ok' } } })
    ) as typeof fetch;

    const stats = await reconcileRiverAlertPushReceipts({
      now: new Date('2026-07-26T12:30:00.000Z'),
      fetchImpl,
    });

    expect(stats).toMatchObject({ checked: 1, delivered: 1, failed: 0 });
    expect((await listRiverAlertEvents())[0]).toMatchObject({
      deliveryStatus: 'delivered',
      deliveryError: null,
    });
  });

  it('records provider errors and deactivates an unregistered device alert', async () => {
    const alert = await createPushAlert();
    await appendAcceptedPushEvent(alert.alert.id, 'ticket_gone');
    const fetchImpl = vi.fn(async () =>
      Response.json({
        data: {
          ticket_gone: {
            status: 'error',
            message: 'The device is no longer registered.',
            details: { error: 'DeviceNotRegistered' },
          },
        },
      })
    ) as typeof fetch;

    const stats = await reconcileRiverAlertPushReceipts({
      now: new Date('2026-07-26T12:30:00.000Z'),
      fetchImpl,
    });

    expect(stats).toMatchObject({ checked: 1, failed: 1, alertsDeactivated: 1 });
    expect((await listRiverAlertEvents())[0]).toMatchObject({
      deliveryStatus: 'failed',
      deliveryError: 'DeviceNotRegistered',
    });
    expect((await getRiverAlertById(alert.alert.id))?.isActive).toBe(false);
  });

  it('keeps a river alert ticket pending until Expo returns a receipt', async () => {
    const { alert } = await createPushAlert();
    await appendAcceptedPushEvent(alert.id, 'ticket_wait');
    const stats = await reconcileRiverAlertPushReceipts({
      now: new Date('2026-07-26T12:15:00Z'),
      fetchImpl: async () => Response.json({ data: {} }),
    });
    expect(stats).toMatchObject({ checked: 0, missing: 1, alertsDeactivated: 0 });
    expect((await listRiverAlertEvents())[0].deliveryStatus).toBe('accepted');
    expect((await getRiverAlertById(alert.id))?.isActive).toBe(true);
  });

  it('keeps missing area receipts pending and deactivates only the unregistered subscription', async () => {
    const now = new Date('2026-07-26T12:15:00Z');
    const input = { latitude: 45, longitude: -93, locationLabel: 'Minneapolis', maxTravelMinutes: 120,
      timeZone: 'America/Chicago', todayEnabled: true, weekendEnabled: true };
    for (const ticket of ['wait', 'gone']) {
      const { subscription } = await createOrUpdateAreaNotificationSubscription({
        ...input, expoPushToken: `ExponentPushToken[${ticket}]`,
      });
      await appendAreaNotificationEvent({ subscriptionId: subscription.id, notificationType: 'nearby_today',
        title: 'Today', body: 'Route update', routeSlugs: [], sentAt: '2026-07-26T12:00:00Z',
        provider: 'expo', deliveryId: ticket, deliveryStatus: 'accepted' });
    }
    const stats = await reconcileAreaNotificationPushReceipts({
      now, fetchImpl: async () => Response.json({ data: { gone: { status: 'error', details: { error: 'DeviceNotRegistered' } } } }),
    });
    expect(stats).toEqual({ pending: 2, checked: 1, delivered: 0, failed: 1, missing: 1, ambiguous: 0, expired: 0, configurationFailures: 0, subscriptionsDeactivated: 1 });
    for (const event of await listAreaNotificationEvents()) {
      const waiting = event.deliveryId === 'wait';
      expect(event.deliveryStatus).toBe(waiting ? 'accepted' : 'failed');
      expect((await getAreaNotificationSubscription(event.subscriptionId))?.isActive).toBe(waiting);
    }
  });

  it('expires tickets after the provider receipt window without calling Expo', async () => {
    const alert = await createPushAlert();
    await appendAcceptedPushEvent(alert.alert.id, 'ticket_expired', '2026-07-25T10:00:00.000Z');
    const fetchImpl = vi.fn() as unknown as typeof fetch;

    const stats = await reconcileRiverAlertPushReceipts({
      now: new Date('2026-07-26T12:30:00.000Z'),
      fetchImpl,
    });

    expect(stats).toMatchObject({ failed: 0, expired: 1 });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect((await listRiverAlertEvents())[0]).toMatchObject({
      deliveryStatus: 'unresolved',
      deliveryError: 'receipt_expired',
    });
  });
});

async function appendAreaTicket(deliveryId: string) {
  await appendAreaNotificationEvent({ subscriptionId: 'b', notificationType: 'nearby_today',
    title: '', body: '', routeSlugs: [], sentAt: '2026-07-26T12:00:00Z',
    provider: 'expo', deliveryId, deliveryStatus: 'accepted' });
}

async function createPushAlert() {
  return createRiverThresholdAlert({
    expoPushToken: 'ExponentPushToken[test-token]',
    deliveryMethod: 'push',
    riverSlug: 'rice-creek-peltier-to-long-lake',
    riverName: 'Rice Creek',
    riverReach: 'Peltier Lake to Long Lake',
    threshold: 'good',
    initialState: 'below_threshold',
    now: '2026-07-26T10:00:00.000Z',
  });
}

async function appendAcceptedPushEvent(
  alertId: string,
  deliveryId: string,
  sentAt = '2026-07-26T12:00:00.000Z',
  registration?: string,
) {
  await appendRiverAlertEvent({
    alertId, registration,
    riverSlug: 'rice-creek-peltier-to-long-lake',
    threshold: 'good',
    triggeredScore: 75,
    triggeredLabel: 'Good',
    message: 'Rice Creek is paddleable today',
    sentAt,
    deliveryMethod: 'push',
    provider: 'expo',
    deliveryId,
    deliveryKey: `key_${deliveryId}`,
    deliveryStatus: 'accepted',
  });
}
