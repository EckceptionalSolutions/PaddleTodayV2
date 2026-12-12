import { mkdtemp, rm } from 'node:fs/promises';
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
const post = vi.fn(async () => Response.json({ data: { status: 'ok', id: 'fake-ticket' } }));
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
    const update = store.updateAreaNotificationSubscription;
    vi.spyOn(store, 'updateAreaNotificationSubscription').mockImplementation(async (...args) => {
      if (args[1].lastTodaySentAt) throw new Error('update failed');
      return update(...args);
    });
    expect((await run()).failures).toBe(1);
    vi.mocked(store.updateAreaNotificationSubscription).mockRestore();
    expect(await run()).toMatchObject({ recovered: 1, sent: 0 });
    expect((await subscription())?.lastTodaySentAt).toBe(friday);
    expect(post).toHaveBeenCalledTimes(1);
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

  it.each([429, 503, 'rejected', 'missing', 'timeout'])('handles %s without a blind retry', async outcome => {
    if (outcome === 'timeout') post.mockRejectedValueOnce(new Error(destination.expoPushToken));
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
