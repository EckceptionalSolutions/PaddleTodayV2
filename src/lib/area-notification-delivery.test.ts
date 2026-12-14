import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as store from './area-notifications';
import * as blob from './blob-storage';
import * as individual from './alerts';
import { reconcileAreaNotificationPushReceipts } from './area-notification-push-receipts';
import { evaluateAreaNotifications } from './area-notification-evaluator';

vi.mock('./river-snapshots', () => ({
  openAreaAlertBoards: async () => board,
}));

const friday = '2026-08-21T14:00:00.000Z';
const destination = {
  latitude: 44.95, longitude: -93.1, locationLabel: 'Private location',
  maxTravelMinutes: 90, timeZone: 'America/Chicago',
  expoPushToken: 'ExponentPushToken[fake]', todayEnabled: true, weekendEnabled: false,
};
function publication(generatedAt = friday, slug = 'private-route') {
  const river = { slug, name: slug, latitude: 44.95, longitude: -93.1, scoreEligibility: 'scored' };
  const common = { river, generatedAt, liveData: { overall: 'live' }, winterValidUntil: undefined as string | undefined };
  return {
    generatedAt, current: vi.fn(async () => true),
    today: [{ ...common, rating: 'Good', score: 90, readiness: { status: 'ready' }, confidence: { label: 'High' } }],
    weekend: [{ ...common, weekend: { rating: 'Good', confidence: 'Medium', score: 90,
      forecastStartDate: '2026-08-22' as string | null, forecastEndDate: '2026-08-23' } }],
  };
}
const accept = async (_url: string, _init: RequestInit) => Response.json({ data: { status: 'ok', id: 'fake-ticket' } });
const post = vi.fn(accept);
let dir: string;
let board: ReturnType<typeof publication>;
let id: string;
const run = (stamp = board.generatedAt) => evaluateAreaNotifications({ now: new Date(stamp) });
const subscription = () => store.getAreaNotificationSubscription(id);
const enableWeekend = () => store.updateAreaNotificationSubscription(id, { weekendEnabled: true });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'pt-area-'));
  vi.stubEnv('RIVER_ALERTS_CONTAINER_SAS_URL', undefined);
  vi.stubEnv('RIVER_ALERTS_DIR', dir);
  vi.stubEnv('RIVER_ALERTS_BLOB_PREFIX', 'test');
  vi.stubEnv('AREA_NOTIFICATIONS_ENABLED', 'true');
  vi.stubEnv('ALERT_PUSH_START_UTC', '2020-01-01T00:00:00Z');
  vi.stubEnv('AREA_NOTIFICATIONS_DRY_RUN', 'false');
  vi.stubGlobal('fetch', post);
  post.mockClear();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  board = publication();
  id = (await store.createOrUpdateAreaNotificationSubscription(destination)).subscription.id;
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe('nearby delivery windows', () => {
  it.each([false, true])('isolates existing duplicate destinations without losing other sends (weekend %s)', async weekend => {
    const original = (await subscription())!;
    const row = { ...original, todayEnabled: !weekend, weekendEnabled: weekend };
    const write = (subscriptions: store.AreaNotificationSubscription[]) =>
      writeFile(join(dir, 'test/area-notifications/subscriptions.json'), JSON.stringify({ subscriptions }));
    const unique = { ...row, id: 'unique', expoPushToken: 'ExponentPushToken[other]' };
    await write([row, { ...row, id: 'duplicate' }, unique]);
    const stats = await run();
    expect(post).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(post.mock.calls[0][1].body)).to).toBe(unique.expoPushToken);
    expect(stats).toMatchObject({ sent: 1, failures: 2 });
    expect((await subscription())?.todayAttempt).toBeUndefined();
    expect((await subscription())?.weekendAttempt).toBeUndefined();
    await store.updateAreaNotificationSubscription('duplicate', { isActive: false });
    expect(await run()).toMatchObject({ sent: 1, failures: 0 });
    expect(await run()).toMatchObject({ sent: 0, failures: 0 });
  });

  it('rechecks destination ownership after losing a conditional update', async () => {
    const other = (await store.createOrUpdateAreaNotificationSubscription({
      ...destination, expoPushToken: 'ExponentPushToken[other]',
    })).subscription;
    const token = 'ExponentPushToken[replacement]';
    const real = blob.createJsonStorage;
    let raced = false;
    vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
      const storage = real(options);
      return { ...storage, async writeJson(key, value, conditions) {
        if (!raced && key.endsWith('/subscriptions.json')) {
          raced = true;
          const prior = await storage.readJson<{ subscriptions: store.AreaNotificationSubscription[] }>(key);
          prior!.subscriptions.find(row => row.id === other.id)!.expoPushToken = token;
          await storage.writeJson(key, prior, conditions);
          throw new blob.BlobPreconditionError();
        }
        await storage.writeJson(key, value, conditions);
      } };
    });
    await expect(store.updateAreaNotificationSubscription(id, { expoPushToken: token }))
      .rejects.toThrow(store.AreaSubscriptionConflict);
    expect(raced).toBe(true);
    expect((await subscription())?.expoPushToken).toBe(destination.expoPushToken);
    expect((await store.getAreaNotificationSubscription(other.id))?.expoPushToken).toBe(token);
    await store.updateAreaNotificationSubscription(other.id, { isActive: false });
    await expect(store.updateAreaNotificationSubscription(id, { expoPushToken: token }))
      .rejects.toThrow(store.AreaSubscriptionConflict);
  });

  it('rejects an overlapping registration introduced during board verification', async () => {
    board.current.mockImplementationOnce(async () => {
      const row = (await subscription())!;
      const duplicate = { ...row, id: 'duplicate', expoPushToken: ' ' + row.expoPushToken };
      await writeFile(join(dir, 'test/area-notifications/subscriptions.json'), JSON.stringify({ subscriptions: [row, duplicate] }));
      return true;
    });
    expect(await run()).toMatchObject({ sent: 0, failures: 1 });
    expect(post).not.toHaveBeenCalled();
    expect((await subscription())?.todayAttempt?.state).toBe('rejected');
    await expect(store.createOrUpdateAreaNotificationSubscription(destination)).rejects.toThrow(store.AreaSubscriptionConflict);
    await store.updateAreaNotificationSubscription('duplicate', { isActive: false });
    await expect(store.updateAreaNotificationSubscription('duplicate', { isActive: true }))
      .rejects.toThrow(store.AreaSubscriptionConflict);
    const updated = await store.createOrUpdateAreaNotificationSubscription(destination);
    expect(updated.subscription.id).toBe(id);
    board = publication('2026-08-21T14:05:00.000Z');
    expect(await run()).toMatchObject({ sent: 1, failures: 0 });
  });

  it('refuses an incomplete stored row before writing it', async () => {
    const before = await subscription();
    await expect(store.updateAreaNotificationSubscription(id, { latitude: undefined }))
      .rejects.toThrow('Invalid nearby alert update');
    expect(await subscription()).toEqual(before);
  });

  it('rejects older boards after a newer publication had no eligible routes', async () => {
    board = publication('2026-08-21T14:10:00.000Z');
    board.today = [];
    await run();
    board = publication();
    await run('2026-08-21T14:11:00.000Z');
    expect(post).not.toHaveBeenCalled();
    board = publication('2026-08-21T14:15:00.000Z');
    expect((await run()).sent).toBe(1);
  });

  it.each([
    ['2026-08-20T19:59:00Z', 0], // Thursday 14:59 in Chicago
    ['2026-08-20T20:00:00Z', 1],
    ['2026-08-21T00:59:00Z', 1],
    ['2026-08-21T01:00:00Z', 0],
    ['2026-08-21T05:00:00Z', 0], // midnight
    ['2026-08-21T11:59:00Z', 0],
    ['2026-08-21T12:00:00Z', 1],
    ['2026-08-21T16:59:00Z', 1],
    ['2026-08-21T17:00:00Z', 0],
  ] as const)('applies local weekend quiet hours at %s', async (stamp, expected) => {
    await store.updateAreaNotificationSubscription(id, { todayEnabled: false, weekendEnabled: true });
    board = publication(stamp);
    expect((await run()).sent).toBe(expected);
    expect(post).toHaveBeenCalledTimes(expected);
    if (!expected) expect((await subscription())?.weekendAttempt).toBeUndefined();
  });

  it('re-evaluates a recovered forecast Friday morning without sending the overnight version', async () => {
    await store.updateAreaNotificationSubscription(id, { todayEnabled: false, weekendEnabled: true });
    board = publication('2026-08-21T05:00:00Z', 'old-overnight');
    await run();
    expect(post).not.toHaveBeenCalled();
    expect((await subscription())?.lastWeekendKey).toBeNull();
    expect((await run('2026-08-21T12:00:00Z')).unavailable).toBe(1);
    board = publication('2026-08-21T12:01:00Z', 'fresh-morning');
    await run();
    expect(post).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(post.mock.calls)).toContain('fresh-morning');
    expect(JSON.stringify(post.mock.calls)).not.toContain('old-overnight');
  });

  it.each([
    ['2026-08-21T16:59:00Z', 'America/Chicago', '2026-08-21T17:00:00Z', true],
    ['2026-08-20T14:12:00Z', 'Asia/Kathmandu', '2026-08-20T14:15:00Z', true],
    ['2026-08-21T20:58:00Z', 'America/Chicago', '2026-08-21T21:00:00Z', false],
    [friday, 'America/Chicago', '2026-08-21T14:30:00Z', false],
  ] as const)('limits provider retention using the local cutoff at %s', async (stamp, timeZone, cutoff, weekend) => {
    await store.updateAreaNotificationSubscription(id, { timeZone, todayEnabled: !weekend, weekendEnabled: weekend });
    board = publication(stamp);
    expect((await run()).sent).toBe(1);
    expect(JSON.parse(String(post.mock.calls[0][1].body)).expiration).toBe(Date.parse(cutoff) / 1000);
  });

  it('never extends the publication or shortest winter deadline at the provider', async () => {
    await enableWeekend();
    board.today[0].winterValidUntil = '2026-08-21T15:57:00Z';
    expect((await run('2026-08-21T15:55:00Z')).sent).toBe(2);
    expect(post.mock.calls.map(([, args]) => JSON.parse(String(args.body)).expiration))
      .toEqual([Date.parse('2026-08-21T15:57:00Z') / 1000, Date.parse('2026-08-21T16:00:00Z') / 1000]);
  });

  it('keeps private message contents out of new receipt records while retaining the actual push', async () => {
    await run();
    const event = (await store.listAreaNotificationEvents())[0];
    expect(event).toMatchObject({ deliveryId: 'fake-ticket', routeCount: 1, generatedAt: friday });
    for (const value of ['private-route', destination.locationLabel, destination.expoPushToken]) {
      expect(JSON.stringify(post.mock.calls)).toContain(value);
      expect(JSON.stringify(event)).not.toContain(value);
    }
  });

  it('stores each ticket immediately and combines only the final updates for a burst', async () => {
    for (let i = 1; i < 26; i++) {
      await store.createOrUpdateAreaNotificationSubscription({ ...destination, expoPushToken: 'ExponentPushToken[test' + i + ']' });
    }
    let ticketWrites = 0;
    let subscriptionWrites = 0;
    const create = blob.createJsonStorage;
    vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
      const storage = create(options);
      return { ...storage, async writeJson(key, value, condition) {
        if (key.endsWith('area-notifications/events.json')) ticketWrites++;
        if (key.endsWith('area-notifications/subscriptions.json')) subscriptionWrites++;
        return storage.writeJson(key, value, condition);
      } };
    });
    const visible: number[] = [];
    post.mockImplementation(async () => {
      visible.push(ticketWrites);
      return Response.json({ data: { status: 'ok', id: 'fake-' + visible.length } });
    });
    try {
      expect(await run()).toMatchObject({ sent: 26, failures: 0 });
      expect(visible).toEqual(Array.from({ length: 26 }, (_, i) => i));
      expect(ticketWrites).toBe(26);
      expect(subscriptionWrites).toBe(28);
      expect((await store.listAreaNotificationSubscriptions()).every(s => s.lastTodaySentAt === friday)).toBe(true);
      await run();
      expect(subscriptionWrites).toBe(28);
      expect(post).toHaveBeenCalledTimes(26);
    } finally { post.mockImplementation(accept); }
  });

  it.each([undefined, 'hold', 'enabled', friday])('holds eligible nearby Today and Weekend without claiming windows (%s)', async value => {
    vi.stubEnv('ALERT_PUSH_START_UTC', value);
    await enableWeekend();
    const before = await subscription();
    expect(await run()).toMatchObject({ pushHeld: 2, sent: 0, accepted: 0, simulated: 0, failures: 0 });
    expect(await subscription()).toEqual(before);
    expect(await store.listAreaNotificationEvents()).toEqual([]);
    expect(post).not.toHaveBeenCalled();
    vi.stubEnv('ALERT_PUSH_START_UTC', friday);
    expect(await run()).toMatchObject({ pushHeld: 2 });
    board = publication('2026-08-21T14:05:00.000Z');
    expect(await run()).toMatchObject({ pushHeld: 0, accepted: 2 });
    await run();
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('only reports a generation when the area evaluator opened a board', async () => {
    vi.stubEnv('AREA_NOTIFICATIONS_ENABLED', 'false');
    expect(await run()).toMatchObject({ enabled: false, generationMs: null });
    vi.stubEnv('AREA_NOTIFICATIONS_ENABLED', 'true');
    vi.stubEnv('AREA_NOTIFICATIONS_DRY_RUN', 'true');
    await enableWeekend();
    expect(await run()).toMatchObject({ simulated: 2, generationMs: Date.parse(board.generatedAt) });
    expect(post).not.toHaveBeenCalled();
  });

  it('simulates both windows without identifying a subscriber or consuming a real send', async () => {
    await enableWeekend();
    const before = await subscription();
    vi.stubEnv('AREA_NOTIFICATIONS_DRY_RUN', 'true');
    expect(await run()).toMatchObject({ simulated: 2, sent: 0, accepted: 0 });
    expect(await subscription()).toEqual(before);
    expect(await store.listAreaNotificationEvents()).toEqual([]);
    expect(post).not.toHaveBeenCalled();
    for (const value of [id, destination.expoPushToken, destination.locationLabel, 'private-route']) {
      expect(JSON.stringify(vi.mocked(console.log).mock.calls)).not.toContain(value);
    }
    vi.stubEnv('AREA_NOTIFICATIONS_DRY_RUN', 'false');
    expect(await run()).toMatchObject({ sent: 2, accepted: 2 });
  });

  it('allows one handoff per kind across overlapping runs and changing route lists', async () => {
    await enableWeekend();
    await Promise.all([run(), run()]);
    board = publication('2026-08-21T14:10:00Z', 'another');
    await run();
    expect(post).toHaveBeenCalledTimes(2);
    expect((await store.listAreaNotificationEvents()).map(e => e.notificationType).sort())
      .toEqual(['nearby_today', 'weekend_outlook']);
  });

  it('does not replay an acceptance lost before event storage, even on another generation', async () => {
    vi.spyOn(store, 'appendAreaNotificationEvent').mockRejectedValueOnce(new Error('write failed'));
    expect(await run()).toMatchObject({ failures: 1, accepted: 1, sent: 0 });
    board = publication('2026-08-21T14:15:00Z', 'another');
    expect(await run()).toMatchObject({ uncertain: 1 });
    expect(post).toHaveBeenCalledTimes(1);
    expect((await subscription())?.lastTodaySentAt).toBeNull();
    board = publication('2026-08-22T14:00:00Z');
    expect((await run()).sent).toBe(1);
  });

  it('reconciles a saved ticket after an interrupted subscription update', async () => {
    vi.spyOn(store, 'finishAreaDeliveries').mockRejectedValueOnce(new Error('update failed'));
    expect((await run()).failures).toBe(1);
    vi.mocked(store.finishAreaDeliveries).mockRestore();
    expect(await run()).toMatchObject({ recovered: 1, sent: 0 });
    expect((await subscription())?.lastTodaySentAt).toBe(friday);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('does not overwrite newer preferences or a newer claim when a completion batch retries', async () => {
    await enableWeekend();
    const create = blob.createJsonStorage;
    let raced = false;
    vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
      const storage = create(options);
      return { ...storage, async writeJson(key, value, condition) {
        if (!raced && key.endsWith('/subscriptions.json') && JSON.stringify(value).includes('"recorded"')) {
          raced = true;
          const prior = await storage.readJson<{ subscriptions: store.AreaNotificationSubscription[] }>(key);
          const [row] = prior!.subscriptions;
          row.isActive = false;
          row.locationLabel = 'Changed while sending';
          row.todayAttempt = { ...row.todayAttempt!, generatedAt: '2026-08-22T14:00:00Z', window: '2026-08-22', key: 'later' };
          await storage.writeJson(key, prior, condition);
          throw new blob.BlobPreconditionError();
        }
        return storage.writeJson(key, value, condition);
      } };
    });
    expect(await run()).toMatchObject({ sent: 2, failures: 1 });
    expect(raced).toBe(true);
    expect(await subscription()).toMatchObject({
      isActive: false, locationLabel: 'Changed while sending', lastTodaySentAt: null,
      todayAttempt: { key: 'later', state: 'pending' }, weekendAttempt: { state: 'recorded' },
    });
    expect(await store.listAreaNotificationEvents()).toHaveLength(2);
  });

  it('recovers both windows from tickets when an entire completion batch is lost', async () => {
    await enableWeekend();
    vi.spyOn(store, 'finishAreaDeliveries').mockRejectedValueOnce(new Error('lost batch'));
    expect(await run()).toMatchObject({ failures: 2, sent: 2 });
    expect(await run()).toMatchObject({ sent: 0, recovered: 2, failures: 0 });
    expect(await subscription()).toMatchObject({ lastTodaySentAt: friday, lastWeekendKey: '2026-08-22' });
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('loses an ETag retry to the worker that already claimed the window', async () => {
    const create = blob.createJsonStorage;
    let raced = false;
    vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
      const storage = create(options);
      return { ...storage, async writeJson(key, value, condition) {
        await storage.writeJson(key, value, condition);
        if (!raced && key.endsWith('/subscriptions.json')) {
          raced = true;
          expect(condition?.ifMatch).toBeTruthy();
          throw new blob.BlobPreconditionError();
        }
      } };
    });
    await run();
    expect(raced).toBe(true);
    expect(post).not.toHaveBeenCalled();
  });

  it.each([429, 503, 'rejected', 'contradictory', 'mixed', 'conflict', 'envelope', 'missing', 'timeout'])('handles %s without a blind retry', async outcome => {
    if (outcome === 'timeout') post.mockRejectedValueOnce(new Error(destination.expoPushToken));
    else if (outcome === 'mixed') post.mockResolvedValueOnce(Response.json({ data: [{ status: 'error' }, { status: 'ok', id: 'maybe' }] }));
    else if (outcome === 'conflict') post.mockResolvedValueOnce(Response.json({ data: { status: 'ok', id: 'maybe', details: { error: 'InvalidCredentials' } } }));
    else if (outcome === 'envelope') post.mockResolvedValueOnce(Response.json({ errors: [{ code: 'UNKNOWN' }], data: { status: 'error' } }));
    else if (outcome === 'contradictory') post.mockResolvedValueOnce(Response.json({ data: { status: 'error', id: 'maybe' } }));
    else if (typeof outcome === 'number') post.mockResolvedValueOnce(new Response(null, { status: outcome }));
    else post.mockResolvedValueOnce(Response.json({ data: { status: outcome === 'missing' ? 'ok' : 'error' } }));
    expect((await run()).failures).toBe(1);
    await run();
    expect(post).toHaveBeenCalledTimes(1);
    board = publication('2026-08-21T14:10:00Z');
    await run();
    expect(post).toHaveBeenCalledTimes(outcome === 'rejected' || outcome === 429 ? 2 : 1);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(destination.expoPushToken);
  });

  it('blocks an invalidated publication and opt-out during final checks', async () => {
    board.current.mockResolvedValue(false);
    await run();
    expect(post).not.toHaveBeenCalled();
    board = publication('2026-08-21T14:05:00Z');
    board.current.mockImplementation(async () => {
      await store.updateAreaNotificationSubscription(id, { isActive: false });
      return true;
    });
    await run();
    expect((await subscription())?.isActive).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it.each(['reservation', 'event'] as const)('rechecks a threshold %s created during final board verification', async kind => {
    const alerts: individual.RiverThresholdAlert[] = [];
    const events: individual.RiverAlertEvent[] = [];
    const list = vi.spyOn(individual, 'listRiverAlerts').mockImplementation(async () => [...alerts]);
    vi.spyOn(individual, 'listRiverAlertEvents').mockImplementation(async () => [...events]);
    board.current.mockImplementation(async () => {
      alerts.push({ id: 'individual', isActive: true, deliveryMethod: 'push', expoPushToken: destination.expoPushToken,
        riverSlug: 'private-route', ...(kind === 'reservation' && { attempt: { state: 'pending', reservedAt: friday } }),
      } as individual.RiverThresholdAlert);
      if (kind === 'event') events.push({ alertId: 'individual', deliveryMethod: 'push', sentAt: friday } as individual.RiverAlertEvent);
      return true;
    });
    const result = await run();
    expect(board.current).toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(result).toMatchObject({ sent: 0, accepted: 0, failures: 0, skipped: 1 });
    expect((await subscription())?.todayAttempt?.state).toBe('rejected');
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('suppresses Today while a matching individual push is in flight', async () => {
    vi.spyOn(individual, 'listRiverAlerts').mockResolvedValue([{
      isActive: true, deliveryMethod: 'push', expoPushToken: destination.expoPushToken,
      riverSlug: 'private-route', attempt: { state: 'pending', reservedAt: friday },
    } as individual.RiverThresholdAlert]);
    await run();
    expect(post).not.toHaveBeenCalled();
  });

  it.each([null, '2026-08-15', '2026-08-29', 'invalid'])('withholds undated or wrong weekend %s', async start => {
    await enableWeekend();
    board.weekend[0].weekend.forecastStartDate = start;
    expect((await run()).sent).toBe(1);
    expect((await store.listAreaNotificationEvents())[0].notificationType).toBe('nearby_today');
  });

  it('ignores an old destination failure after a token changes and changes back', async () => {
    await run();
    await store.updateAreaNotificationSubscription(id, { expoPushToken: 'ExponentPushToken[other]' });
    await store.updateAreaNotificationSubscription(id, { expoPushToken: destination.expoPushToken });
    const stats = await reconcileAreaNotificationPushReceipts({
      now: new Date('2026-08-21T14:20:00Z'),
      fetchImpl: async () => Response.json({ data: {
        'fake-ticket': { status: 'error', details: { error: 'DeviceNotRegistered' } },
      } }),
    });
    expect(stats).toMatchObject({ failed: 1, subscriptionsDeactivated: 0 });
    expect((await subscription())?.isActive).toBe(true);
    expect(await run()).toMatchObject({ sent: 0 });
  });

  it('refuses a delayed handoff even before the subscription and provider window expire', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(friday));
      board.current.mockImplementation(async () => {
        vi.setSystemTime(new Date(Date.parse(friday) + 60_000));
        return true;
      });
      expect(await evaluateAreaNotifications()).toMatchObject({ pushDeferred: 1, sent: 0, failures: 0 });
      expect((await subscription())?.todayAttempt?.state).toBe('rejected');
      expect(post).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it('rechecks the local window at dispatch and keeps the other window independent', async () => {
    await enableWeekend();
    board = publication('2026-08-21T16:59:59.000Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(board.generatedAt));
      board.current.mockImplementation(async () => {
        vi.setSystemTime(new Date('2026-08-21T17:00:00Z'));
        return true;
      });
      expect(await evaluateAreaNotifications()).toMatchObject({ sent: 1, skipped: 1 });
      expect((await store.listAreaNotificationEvents())[0].notificationType).toBe('nearby_today');
    } finally { vi.useRealTimers(); }
  });

  it('keeps a Thursday weekend claim through Friday and permits the next weekend', async () => {
    await store.updateAreaNotificationSubscription(id, { todayEnabled: false, weekendEnabled: true });
    board = publication('2026-08-20T21:00:00Z');
    board.weekend[0].weekend.forecastEndDate = '2026-08-24';
    expect((await run()).sent).toBe(1);
    board = publication();
    expect((await run()).sent).toBe(0);
    board = publication('2026-08-28T14:00:00Z');
    board.weekend[0].weekend.forecastStartDate = '2026-08-29';
    board.weekend[0].weekend.forecastEndDate = '2026-08-30';
    expect((await run()).sent).toBe(1);
  });

  it('rejects expired winter evidence and old or future publications', async () => {
    await enableWeekend();
    await run('2026-08-21T16:01:00Z');
    await run('2026-08-21T13:54:00Z');
    board.today[0].winterValidUntil = board.weekend[0].winterValidUntil = friday;
    await run();
    expect(post).not.toHaveBeenCalled();
  });
});
