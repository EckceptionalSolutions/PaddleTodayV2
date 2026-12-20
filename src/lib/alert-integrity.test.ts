import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callStateForDecision } from '@paddletoday/api-contract';
import { listRivers, listScoredRivers } from './rivers';
import { routeInventory } from '../data/rivers';
import { alertCatalog } from './alert-publication';
import { reviewedWaterStations } from '../data/winter-evidence';
import { scoreRiverCondition } from './scoring';
import { serializeDetailResult, serializeSummaryResult } from './api-contract';
import * as blob from './blob-storage';
import * as nearbyStore from './area-notifications';
import { listAreaNotificationSubscriptions } from './area-notifications';
import * as alertStore from './alerts';
import { sendAzureEmail } from './email-transport';
import { updateRiverAlert, updateRiverAlertEvent, createRiverThresholdAlert, getRiverAlertById, listRiverAlertEvents, type RiverThresholdAlert } from './alerts';
import { openAreaAlertBoards, openAlertCommit, getStoredRiverDetailSnapshot } from './river-snapshots';
import { initialAlertStateForSnapshot } from './alert-policy';
import { evaluateAlertSnapshot, evaluateRiverAlerts } from './alert-evaluator';
import { eligibleTodayRoutes, evaluateAreaNotifications } from './area-notification-evaluator';
import { sendRiverAlertEmail } from './alert-email';
import { reconcileRiverAlertPushReceipts } from './alert-push-receipts';
import { sendRiverAlertPush } from './alert-push';
import type { WeatherSnapshot } from './types';

vi.mock('./river-snapshots', () => ({ openAreaAlertBoards: vi.fn(), getStoredRiverDetailSnapshot: vi.fn(), openAlertCommit: vi.fn() }));
beforeEach(() => {
  vi.stubEnv('ALERT_EMAIL_START_UTC', '2020-01-01T00:00:00Z');
  vi.stubEnv('ALERT_PUSH_START_UTC', '2020-01-01T00:00:00Z');
  vi.mocked(openAlertCommit).mockResolvedValue({ publication: { generatedAt, detailLayout: undefined }, matches: () => true, current: async () => true });
});
vi.mock('./email-transport', async (importOriginal) => ({
  ...await importOriginal<typeof import('./email-transport')>(),
  sendAzureEmail: vi.fn(async () => ({ id: 'synthetic' })),
}));

const now = new Date('2026-06-12T16:00:00Z');
const generatedAt = now.toISOString();
const river = listScoredRivers().find(r => r.slug === 'rice-creek-peltier-to-long-lake')!;
const area = { ...river, maxTravelMinutes: 60 };
const armed = { threshold: 'good', lastState: 'below_threshold', lastTriggeredAt: null } as RiverThresholdAlert;
function fixture(change: Partial<WeatherSnapshot> = {}, route = river, waterTempF: number | null = 70) {
  const { unit, id, provider } = route.gaugeSource;
  const { thresholdModel, idealMin, idealMax, tooLow } = route.profile;
  const minimum = thresholdModel === 'minimum-only' ? idealMin ?? tooLow : idealMin;
  if (minimum == null || (thresholdModel !== 'minimum-only' && idealMax == null)) throw new Error('Incomplete fixture profile');
  const current = thresholdModel === 'minimum-only' ? minimum * 1.1 : (minimum + idealMax!) / 2;
  const score = scoreRiverCondition({
    river: route, now, winterPolicy: true,
    gauge: {
      sourceId: id, unit, observedAt: generatedAt, current,
      trend: 'steady', delta24h: 0, changePercent24h: 0, recentSamples: [], gaugeHeightNow: unit === 'ft' ? current : null,
      dischargeNow: unit === 'cfs' ? current : null, waterTempF, waterTempObservedAt: waterTempF == null ? null : generatedAt, waterTempSource: null, gaugeSource: provider,
    },
    weather: {
      timeZone: 'America/Chicago', observedAt: generatedAt, temperatureF: 72, windMph: 5, gustMph: 7,
      currentPrecipitationIn: 0, next12hPrecipProbabilityMax: 0, next12hPrecipitationIn: 0,
      next12hPrecipStartsInHours: null, next12hWindMphMax: 6, next12hStormRisk: false,
      weatherCode: null, conditionLabel: 'Clear', todayHourly: [], hourlyAir: { start: generatedAt, values: Array(60).fill(72) },
      tomorrow: null, weekend: null, recentRain24hIn: 0, recentRain72hIn: 0, precipitationProbabilityNow: 0,
      rainTimingLabel: 'None', weatherSource: 'NWS forecast', rainfallSource: null, waterTempSource: null, ...change,
    },
  });
  return { generatedAt, result: serializeDetailResult(score), summary: serializeSummaryResult(score),
    snapshotStatus: 'fresh' as const, snapshotAgeSeconds: 0 };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('scheduled alert roster checks', () => {
  beforeEach(() => {
    vi.stubEnv('RIVER_ALERTS_REQUIRE_ROSTER', 'true');
    vi.stubEnv('RIVER_ALERTS_CONTAINER_SAS_URL', 'https://storage.invalid/alerts');
  });

  it('accepts explicitly empty threshold and area rosters', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ alerts: [] }))
      .mockResolvedValueOnce(Response.json({ subscriptions: [] })));
    expect(await alertStore.listRiverAlerts()).toEqual([]);
    expect(await listAreaNotificationSubscriptions()).toEqual([]);
  });

  it('keeps first-use behavior outside scheduled evaluations and for optional event logs', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, {
      status: 404, headers: { 'x-ms-error-code': 'BlobNotFound' },
    })));
    await expect(alertStore.listRiverAlerts()).rejects.toThrow();
    await expect(listAreaNotificationSubscriptions()).rejects.toThrow();
    expect(await listRiverAlertEvents()).toEqual([]);
    vi.stubEnv('RIVER_ALERTS_REQUIRE_ROSTER', undefined);
    expect(await alertStore.listRiverAlerts()).toEqual([]);
    expect(await listAreaNotificationSubscriptions()).toEqual([]);
  });

  it.each(['ContainerNotFound', ''])('rejects storage 404s without proof of a missing blob (%s)', async code => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, {
      status: 404, headers: { 'x-ms-error-code': code },
    })));
    await expect(listRiverAlertEvents()).rejects.toThrow();
    await expect(listAreaNotificationSubscriptions()).rejects.toThrow();
  });

  it.each(['bad-url', '  ', undefined])('rejects unavailable configured storage (%s)', async url => {
    vi.stubEnv('RIVER_ALERTS_CONTAINER_SAS_URL', url);
    vi.stubGlobal('fetch', vi.fn());
    await expect(alertStore.listRiverAlerts()).rejects.toThrow();
    await expect(listAreaNotificationSubscriptions()).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('durable threshold crossing reservations', () => {
  async function subscription(method: 'push' | 'email' = 'push') {
    const dir = await mkdtemp(join(tmpdir(), 'pt-reservation-'));
    vi.stubEnv('RIVER_ALERTS_CONTAINER_SAS_URL', undefined);
    vi.stubEnv('RIVER_ALERTS_DIR', dir);
    vi.stubEnv('RIVER_ALERTS_BLOB_PREFIX', 'test');
    vi.stubEnv('ALERTS_EMAIL_PROVIDER', 'azure');
    vi.stubEnv('ACS_EMAIL_CONNECTION_STRING', 'fake');
    vi.stubEnv('ALERTS_FROM_EMAIL', 'fixture@example.invalid');
    vi.stubEnv('SITE_URL', 'https://example.invalid');
    vi.stubEnv('ALERTS_SIGNING_SECRET', 'fake');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const post = vi.fn(async () => Response.json({ data: { status: 'ok', id: 'ticket' } }));
    vi.stubGlobal('fetch', post);
    const { alert } = await createRiverThresholdAlert({
      deliveryMethod: method, email: 'fixture@example.invalid', expoPushToken: 'ExponentPushToken[fake]',
      riverSlug: river.slug, riverName: river.name, riverReach: river.reach, threshold: 'good',
      initialState: 'below_threshold', now: generatedAt,
    });
    async function run(hours = 0, low = false, readHours = hours) {
      const date = new Date(now.getTime() + hours * 3600000);
      const snapshot = fixture();
      snapshot.generatedAt = snapshot.result.generatedAt = date.toISOString();
      const readAt = new Date(now.getTime() + readHours * 3600000);
      snapshot.result.winterValidUntil = new Date(readAt.getTime() + 3600000).toISOString();
      vi.mocked(openAlertCommit).mockResolvedValue({
        publication: { generatedAt: snapshot.generatedAt, detailLayout: undefined },
        matches: () => true, current: async () => true,
      });
      if (low) {
        snapshot.result.rating = 'Fair';
        snapshot.result.readiness.status = 'verify';
      }
      vi.mocked(getStoredRiverDetailSnapshot).mockImplementation(async (slug, options) =>
        options?.commit?.matches(slug, snapshot) ? snapshot : null);
      return evaluateRiverAlerts({ now: readAt });
    }
    return { run, alert, post, dispose: () => rm(dir, { recursive: true, force: true }) };
  }

  async function overlapping() {
    const test = await subscription();
    vi.stubEnv('AREA_NOTIFICATIONS_ENABLED', 'true');
    vi.stubEnv('AREA_NOTIFICATIONS_DRY_RUN', 'false');
    const { subscription: nearby } = await nearbyStore.createOrUpdateAreaNotificationSubscription({
      expoPushToken: test.alert.expoPushToken!, latitude: river.latitude, longitude: river.longitude,
      timeZone: 'America/Chicago', maxTravelMinutes: 120, locationLabel: 'Local', todayEnabled: true, weekendEnabled: false,
    });
    const { summary } = fixture();
    vi.mocked(openAreaAlertBoards).mockResolvedValue({ generatedAt, current: async () => true, today: [
      { ...summary, river: { ...summary.river, slug: 'other-route' }, score: 99 }, summary,
    ], weekend: null });
    return { ...test, nearby, areaRun: () => evaluateAreaNotifications({ now }) };
  }

  it('refuses uncoordinated standalone handoffs when NODE_ENV and shared storage are unset', async () => {
    const { run, areaRun, alert, nearby, post, dispose } = await overlapping();
    vi.stubEnv('NODE_ENV', undefined);
    try {
      expect(await run()).toMatchObject({ pushFailures: 1, triggered: 0 });
      expect(await areaRun()).toMatchObject({ failures: 1, sent: 0 });
      expect(post).not.toHaveBeenCalled();
      expect((await getRiverAlertById(alert.id))?.attempt).toBeUndefined();
      expect((await nearbyStore.getAreaNotificationSubscription(nearby.id))?.todayAttempt).toBeUndefined();
    } finally { await dispose(); }
  });

  it('keeps a failed final ownership read out of the provider and allows a fresh generation', async () => {
    const { run, alert, post, dispose } = await subscription();
    const create = blob.createJsonStorage;
    let checks = 0;
    try {
      vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
        const store = create(options);
        return { ...store, async readJsonWithEtag<T>(path: string) {
          if (path.includes('/push-coordination/') && ++checks === 2) throw Error('read failed');
          return store.readJsonWithEtag<T>(path);
        } };
      });
      expect(await run()).toMatchObject({ triggered: 0, pushDeferred: 1, uncertain: 0 });
      expect(post).not.toHaveBeenCalled();
      expect((await getRiverAlertById(alert.id))?.attempt?.state).toBe('rejected');
      expect((await run(1)).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it('defers a threshold crossing that races the final nearby subscription read without consuming it', async () => {
    const { run, areaRun, alert, post, dispose } = await overlapping();
    const read = nearbyStore.listAreaNotificationSubscriptions;
    let competitor;
    try {
      vi.spyOn(nearbyStore, 'listAreaNotificationSubscriptions')
        .mockImplementationOnce(read) // Initial roster
        .mockImplementationOnce(async options => {
          competitor = await run();
          return read(options);
        });
      const today = await areaRun();
      expect(post).toHaveBeenCalledTimes(1);
      expect(today.sent).toBe(1);
      expect(competitor).toMatchObject({ pushDeferred: 1, triggered: 0, uncertain: 0 });
      expect(await getRiverAlertById(alert.id)).toEqual(alert);
      expect((await run(1)).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it.each(['timeout', 'lost-event', 'rejected'])('retains an uncertain nearby claim but releases a definite refusal (%s)', async outcome => {
    const { run, areaRun, alert, post, dispose } = await overlapping();
    try {
      if (outcome === 'timeout') post.mockRejectedValueOnce(new Error('connection lost'));
      if (outcome === 'lost-event') vi.spyOn(nearbyStore, 'appendAreaNotificationEvent').mockRejectedValueOnce(new Error('storage'));
      if (outcome === 'rejected') post.mockResolvedValueOnce(new Response(null, { status: 429 }));
      const area = await areaRun();
      expect(area.uncertain).toBe(outcome === 'rejected' ? 0 : 1);
      const threshold = await run();
      if (outcome === 'rejected') {
        expect(threshold.triggered).toBe(1);
      } else {
        expect(threshold).toMatchObject({ pushDeferred: 1, triggered: 0 });
        expect(await getRiverAlertById(alert.id)).toEqual(alert);
        expect(post).toHaveBeenCalledTimes(1);
        expect((await run(1)).triggered).toBe(1);
        expect((await evaluateAreaNotifications({ now: new Date(+now + 3_600_000) })).uncertain).toBe(1);
      }
      expect(post).toHaveBeenCalledTimes(2);
    } finally { await dispose(); }
  });

  it('keeps Today unclaimed while a competing individual push begins its reservation', async () => {
    const { run, areaRun, nearby, post, dispose } = await overlapping();
    const update = alertStore.updateRiverAlert;
    let competitor;
    try {
      vi.spyOn(alertStore, 'updateRiverAlert').mockImplementationOnce(async (...args) => {
        competitor = await areaRun();
        return update(...args);
      });
      const threshold = await run();
      expect(post).toHaveBeenCalledTimes(1);
      expect(threshold.triggered).toBe(1);
      expect(competitor).toMatchObject({ pushDeferred: 1, sent: 0 });
      expect((await nearbyStore.getAreaNotificationSubscription(nearby.id))?.todayAttempt).toBeUndefined();
      expect((await areaRun()).sent).toBe(0);
      expect(post).toHaveBeenCalledTimes(1);
    } finally { await dispose(); }
  });

  it.each([undefined, 'hold', 'true', '2026-02-30T00:00:00Z', '2026-06-12T16:00:00', generatedAt])(
    'does not reserve or send a threshold push while held (%s)', async setting => {
      const { run, post, alert, dispose } = await subscription();
      try {
        vi.stubEnv('ALERT_PUSH_START_UTC', setting);
        const before = await getRiverAlertById(alert.id);
        expect(await run()).toMatchObject({ evaluated: 1, pushHeld: 1, triggered: 0, pushesSent: 0, pushFailures: 0 });
        expect(await getRiverAlertById(alert.id)).toEqual(before);
        expect(await listRiverAlertEvents()).toEqual([]);
        expect(post).not.toHaveBeenCalled();
        vi.stubEnv('ALERT_PUSH_START_UTC', generatedAt);
        expect(await run()).toMatchObject({ pushHeld: 1 });
        expect(await run(1)).toMatchObject({ pushHeld: 0, pushesSent: 1 });
        await run(1);
        expect(post).toHaveBeenCalledTimes(1);
      } finally { await dispose(); }
    });

  it('holds older push records without a delivery method instead of falling through to email', async () => {
    const { run, alert, post, dispose } = await subscription();
    try {
      vi.stubEnv('ALERT_PUSH_START_UTC', 'hold');
      vi.mocked(sendAzureEmail).mockClear();
      const legacy = { ...alert, deliveryMethod: undefined } as unknown as RiverThresholdAlert;
      vi.spyOn(alertStore, 'listRiverAlerts').mockResolvedValueOnce([legacy]);
      expect(await run()).toMatchObject({ pushHeld: 1, emailsSent: 0 });
      expect(sendAzureEmail).not.toHaveBeenCalled();
      expect(post).not.toHaveBeenCalled();
    } finally { await dispose(); }
  });

  it.each([
    [undefined, 'hold'], ['', 'hold'], ['hold', 'hold'], ['true', 'invalid'],
    ['2026-02-30T00:00:00Z', 'invalid'], ['2026-06-12T15:00:00', 'invalid'],
    ['2026-06-12T17:00:00Z', 'armed'], [generatedAt, 'armed'],
  ] as const)('keeps an email crossing unclaimed until fresh evidence after %s', async (setting, mode) => {
    const { run, alert, dispose } = await subscription('email');
    try {
      vi.stubEnv('ALERT_EMAIL_START_UTC', setting);
      vi.mocked(sendAzureEmail).mockClear();
      const before = await getRiverAlertById(alert.id);
      expect(await run()).toMatchObject({
        evaluated: 1, emailMode: mode, emailHeld: 1, pushHeld: 0, triggered: 0, emailsSent: 0, emailFailures: 0,
      });
      expect(await getRiverAlertById(alert.id)).toEqual(before);
      expect(await listRiverAlertEvents()).toEqual([]);
      await expect(sendRiverAlertEmail({ alert, snapshot: fixture(), now })).rejects.toThrow('Email delivery held');
      expect(sendAzureEmail).not.toHaveBeenCalled();
      vi.stubEnv('ALERT_EMAIL_START_UTC', generatedAt);
      expect(await run(0, false, 0.1)).toMatchObject({ emailHeld: 1 });
      expect(await run(1)).toMatchObject({ emailHeld: 0, emailsSent: 1 });
      await run(1);
      expect(sendAzureEmail).toHaveBeenCalledTimes(1);
    } finally { await dispose(); }
  });

  it('evaluates push independently while email is held without email credentials', async () => {
    const { run, alert, post, dispose } = await subscription('email');
    try {
      vi.stubEnv('ALERT_EMAIL_START_UTC', 'hold');
      vi.stubEnv('ACS_EMAIL_CONNECTION_STRING', undefined);
      vi.mocked(sendAzureEmail).mockClear();
      await createRiverThresholdAlert({
        deliveryMethod: 'push', expoPushToken: 'ExponentPushToken[other]', riverSlug: river.slug,
        riverName: river.name, riverReach: river.reach, threshold: 'good', initialState: 'below_threshold', now: generatedAt,
      });
      expect(await run()).toMatchObject({ evaluated: 2, emailHeld: 1, emailFailures: 0, pushesSent: 1, triggered: 1 });
      expect((await getRiverAlertById(alert.id))?.attempt).toBeUndefined();
      expect(post).toHaveBeenCalledTimes(1);
      expect(sendAzureEmail).not.toHaveBeenCalled();
    } finally { await dispose(); }
  });

  it('preserves an uncertain email handoff across a hold and observed lows', async () => {
    const { run, alert, dispose } = await subscription('email');
    try {
      vi.mocked(sendAzureEmail).mockClear().mockRejectedValueOnce(new Error('unknown'));
      await run();
      const previous = (await getRiverAlertById(alert.id))?.attempt;
      expect(previous?.state).toBe('pending');
      vi.stubEnv('ALERT_EMAIL_START_UTC', 'hold');
      await run(1, true);
      await run(4, true);
      expect((await getRiverAlertById(alert.id))?.attempt).toEqual(previous);
      expect(sendAzureEmail).toHaveBeenCalledTimes(1);
    } finally { await dispose(); }
  });

  it('keeps email working on the same board as a held push', async () => {
    const { run, alert, post, dispose } = await subscription();
    try {
      vi.stubEnv('ALERT_PUSH_START_UTC', 'hold');
      vi.mocked(sendAzureEmail).mockClear();
      await createRiverThresholdAlert({
        deliveryMethod: 'email', email: 'other@example.invalid', riverSlug: river.slug, riverName: river.name,
        riverReach: river.reach, threshold: 'good', initialState: 'below_threshold', now: generatedAt,
      });
      expect(await run()).toMatchObject({ evaluated: 2, emailsSent: 1, pushHeld: 1, triggered: 1, pushesSent: 0 });
      expect((await getRiverAlertById(alert.id))?.attempt).toBeUndefined();
      expect(sendAzureEmail).toHaveBeenCalledTimes(1);
      expect(post).not.toHaveBeenCalled();
    } finally { await dispose(); }
  });

  it('does not release an unknown push attempt while delivery is held', async () => {
    const { run, alert, post, dispose } = await subscription();
    try {
      post.mockRejectedValueOnce(new Error('unknown'));
      await run();
      const previous = (await getRiverAlertById(alert.id))?.attempt;
      expect(previous?.state).toBe('pending');
      vi.stubEnv('ALERT_PUSH_START_UTC', 'hold');
      await run(1, true);
      await run(4, true);
      expect((await getRiverAlertById(alert.id))?.attempt).toEqual(previous);
      expect(post).toHaveBeenCalledTimes(1);
    } finally { await dispose(); }
  });

  it('reports no generation when opening the board fails', async () => {
    const { run, post, dispose } = await subscription();
    try {
      vi.mocked(openAlertCommit).mockRejectedValueOnce(new Error('Unavailable'));
      expect(await run()).toMatchObject({ generationMs: null, snapshotFailures: 1, triggered: 0 });
      expect(post).not.toHaveBeenCalled();
    } finally { await dispose(); }
  });

  it('holds only known inventory outside the scored catalog', () => {
    const { knownUnscored, slugs } = alertCatalog(listRivers(), routeInventory);
    const scored = new Set(slugs);
    expect(knownUnscored?.size).toBeGreaterThan(0);
    expect(knownUnscored?.has('unknown-fixture')).toBe(false);
    expect([...knownUnscored!].every(slug => !scored.has(slug))).toBe(true);
    expect(routeInventory.every(r => scored.has(r.slug) || knownUnscored?.has(r.slug))).toBe(true);
  });

  it('fails closed when a scored subscription has no detail', async () => {
    const { run, post, dispose } = await subscription();
    try {
      vi.mocked(getStoredRiverDetailSnapshot).mockResolvedValueOnce(null);
      expect(await run()).toMatchObject({ generationMs: Date.parse(generatedAt), catalogHeld: 0, snapshotFailures: 1, evaluated: 0, triggered: 0 });
      expect(post).not.toHaveBeenCalled();
    } finally { await dispose(); }
  });

  it.each(['email', 'push'] as const)('holds a known unscored %s subscription without fetching or sending', async method => {
    const { run, post, alert, dispose } = await subscription(method);
    try {
      vi.mocked(sendAzureEmail).mockClear();
      vi.mocked(getStoredRiverDetailSnapshot).mockClear();
      vi.mocked(openAlertCommit).mockResolvedValueOnce({
        publication: { generatedAt, detailLayout: undefined },
        knownUnscored: new Set([river.slug]), matches: () => true, current: async () => true,
      });
      expect(await run()).toMatchObject({ generationMs: Date.parse(generatedAt), listed: 1, evaluated: 0, catalogHeld: 1, skipped: 1, snapshotFailures: 0, triggered: 0 });
      expect(getStoredRiverDetailSnapshot).not.toHaveBeenCalled();
      expect(post).not.toHaveBeenCalled();
      expect(sendAzureEmail).not.toHaveBeenCalled();
      expect(await getRiverAlertById(alert.id)).toEqual(alert);
      // A new verified generation with a scored route must be checked normally.
      expect((await run(1)).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it.each(['mismatch', 'replaced', 'unknown'])('never sends for a %s publication, and allows the next one', async fault => {
    const { run, post, dispose } = await subscription();
    try {
      vi.mocked(openAlertCommit).mockResolvedValueOnce({
        publication: { generatedAt, detailLayout: undefined },
        matches: () => fault !== 'mismatch',
        async current() {
          if (fault === 'unknown') throw new Error('version unavailable');
          return false;
        },
      });
      expect(await run()).toMatchObject({ snapshotFailures: 1, triggered: 0 });
      expect(post).not.toHaveBeenCalled();
      expect((await run(1)).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it('binds a real evaluator ticket to the renewed registration and closes it once on a matching failure', async () => {
    const { run, post, alert, dispose } = await subscription();
    try {
      await updateRiverAlert(alert.id, { isActive: false });
      const renewed = await updateRiverAlert(alert.id, { isActive: true });
      expect(renewed?.registration).toBeTruthy();
      expect(await updateRiverAlert(alert.id, { isActive: false }, alert)).toBeNull();
      expect((await run()).triggered).toBe(1);
      const [event] = await listRiverAlertEvents();
      expect(event.registration).toBe(renewed?.registration);
      expect(JSON.stringify(event)).not.toContain('ExponentPushToken');
      const poll = () => reconcileRiverAlertPushReceipts({
        now: new Date(+now + 20 * 60_000),
        fetchImpl: async () => Response.json({ data: { ticket: { status: 'error', details: { error: 'DeviceNotRegistered' } } } }),
      });
      expect((await poll()).alertsDeactivated).toBe(1);
      expect((await poll()).alertsDeactivated).toBe(0);
      expect((await getRiverAlertById(alert.id))?.isActive).toBe(false);
      await run(1);
      expect(post).toHaveBeenCalledTimes(1);
    } finally { await dispose(); }
  });

  it('rechecks the email hold after reserving, before provider handoff', async () => {
    const { run, alert, dispose } = await subscription('email');
    try {
      vi.mocked(sendAzureEmail).mockClear();
      vi.mocked(openAlertCommit).mockResolvedValueOnce({
        publication: { generatedAt, detailLayout: undefined }, matches: () => true,
        async current() {
          vi.stubEnv('ALERT_EMAIL_START_UTC', 'hold');
          return true;
        },
      });
      expect(await run()).toMatchObject({ emailFailures: 1, uncertain: 0, triggered: 0 });
      expect(sendAzureEmail).not.toHaveBeenCalled();
      expect(await getRiverAlertById(alert.id)).toMatchObject({
        lastState: 'below_threshold', lastTriggeredAt: null, attempt: { state: 'rejected' },
      });
      vi.stubEnv('ALERT_EMAIL_START_UTC', generatedAt);
      await run();
      expect(await run(1)).toMatchObject({ triggered: 1, emailsSent: 1 });
      expect(sendAzureEmail).toHaveBeenCalledTimes(1);
    } finally { await dispose(); }
  });

  it.each(['push', 'email'] as const)('recovers a durable %s event during a hold after losing the final write', async method => {
    const { run, post, alert, dispose } = await subscription(method);
    vi.mocked(sendAzureEmail).mockClear();
    const original = alertStore.updateRiverAlert;
    try {
      const write = vi.spyOn(alertStore, 'updateRiverAlert').mockImplementation((id, patch, expected) => {
        if (patch.attempt?.state === 'recorded') throw new Error('lost final update');
        return original(id, patch, expected);
      });
      expect((await run()).uncertain).toBe(1);
      expect(await listRiverAlertEvents()).toHaveLength(1);
      write.mockRestore();
      vi.stubEnv('ALERT_EMAIL_START_UTC', 'hold');
      vi.stubEnv('ALERT_PUSH_START_UTC', 'hold');
      expect(await run(1)).toMatchObject({ recovered: 1, triggered: 0, uncertain: 0 });
      expect(await getRiverAlertById(alert.id)).toMatchObject({ lastTriggeredAt: generatedAt, attempt: { state: 'recorded' } });
      await run(15);
      expect(post).toHaveBeenCalledTimes(method === 'push' ? 1 : 0);
      expect(sendAzureEmail).toHaveBeenCalledTimes(method === 'email' ? 1 : 0);
    } finally { await dispose(); }
  });

  it('loses the reservation on an ETag retry when another worker has won', async () => {
    const { run, post, alert, dispose } = await subscription();
    const create = blob.createJsonStorage;
    try {
      let raced = false;
      vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
        const storage = create(options);
        return { ...storage, async writeJson(key, value, condition) {
          await storage.writeJson(key, value, condition);
          if (!raced && key.endsWith('/alerts.json')) {
            raced = true;
            expect(condition?.ifMatch).toBeTruthy();
            // Another worker committed the exact reservation first.
            throw new blob.BlobPreconditionError();
          }
        } };
      });
      expect((await run()).skipped).toBe(1);
      expect(raced).toBe(true);
      expect(post).not.toHaveBeenCalled();
      expect(await getRiverAlertById(alert.id)).toMatchObject({ attempt: { state: 'pending' } });
      expect((await run(1)).uncertain).toBe(1);
      expect(post).not.toHaveBeenCalled();
    } finally { await dispose(); }
  });

  it('stops on unsubscribe after the claim and refuses stale evaluator writes', async () => {
    const { run, alert, post, dispose } = await subscription();
    const original = alertStore.getRiverAlertById;
    try {
      vi.spyOn(alertStore, 'getRiverAlertById').mockImplementationOnce(async id => {
        await updateRiverAlert(id, { isActive: false, updatedAt: generatedAt });
        return original(id);
      });
      await run();
      expect(await updateRiverAlert(alert.id, { lastState: 'below_threshold' }, alert)).toBeNull();
      expect((await original(alert.id))?.isActive).toBe(false);
      expect(post).not.toHaveBeenCalled();
    } finally { await dispose(); }
  });

  it('does not consume the crossing on an expired or missing snapshot', async () => {
    const { run, alert, post, dispose } = await subscription();
    try {
      const expired = fixture();
      expired.result.winterValidUntil = generatedAt;
      vi.mocked(getStoredRiverDetailSnapshot).mockResolvedValueOnce(expired).mockResolvedValueOnce(null);
      await run();
      await run();
      expect(await getRiverAlertById(alert.id)).not.toHaveProperty('attempt');
      expect(post).not.toHaveBeenCalled();
      expect((await run(1)).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it('checks the shared publication again if a newer generation wins during reservation', async () => {
    const { run, post, dispose } = await subscription();
    const update = alertStore.updateRiverAlert;
    try {
      vi.spyOn(alertStore, 'updateRiverAlert').mockImplementationOnce(async (...args) => {
        const claimed = await update(...args);
        const next = new Date(now.getTime() + 60_000);
        await alertStore.observeAlertPublication(next.toISOString(), next);
        return claimed;
      });
      expect(await run()).toMatchObject({ triggered: 0, snapshotFailures: 1 });
      expect(post).not.toHaveBeenCalled();
      expect((await run(1)).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it('fails closed on a marker write failure without consuming the crossing', async () => {
    const { run, post, dispose } = await subscription();
    const create = blob.createJsonStorage;
    try {
      const failed = vi.spyOn(blob, 'createJsonStorage').mockImplementation(options => {
        const storage = create(options);
        return { ...storage, async writeJson(key, value, condition) {
          if (key.endsWith('/publication.json')) throw new Error('unavailable');
          return storage.writeJson(key, value, condition);
        } };
      });
      expect(await run()).toMatchObject({ snapshotFailures: 1, triggered: 0 });
      expect(post).not.toHaveBeenCalled();
      failed.mockRestore();
      expect((await run()).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it('never advances the shared marker for a dry run or implausible future time', async () => {
    const { run, dispose } = await subscription();
    try {
      const future = new Date(now.getTime() + 3600000);
      expect(await alertStore.observeAlertPublication(future.toISOString(), now)).toBeNull();
      expect(await alertStore.observeAlertPublication(future.toISOString(), future, true)).toBeTruthy();
      expect((await run()).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it('rejects an older Good publication after an unchanged Fair decision', async () => {
    const { run, post, dispose } = await subscription();
    try {
      await run(10 / 60, true);
      expect((await run(0, false, 11 / 60)).triggered).toBe(0);
      expect(post).not.toHaveBeenCalled();
      expect((await run(15 / 60)).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it('requires two hours between low observations even when the worker starts late', async () => {
    const { run, post, alert, dispose } = await subscription();
    try {
      await updateRiverAlert(alert.id, { lastState: 'at_or_above_threshold' });
      await run(0, true);
      expect((await run(5 / 60, true, 2)).pendingRearm).toBe(1);
      await run(2 + 1 / 60);
      expect(post).not.toHaveBeenCalled();
      await run(3, true);
      expect((await run(5, true)).resetToBelow).toBe(1);
      expect((await run(6)).triggered).toBe(1);
    } finally { await dispose(); }
  });

  it('respects cooldown on an uncertain handoff and refuses old evidence after rearm', async () => {
    const { run, post, dispose } = await subscription();
    try {
      post.mockRejectedValueOnce(new Error('timeout'));
      await run();
      await run(1, true);
      expect((await run(3, true)).resetToBelow).toBe(1);
      await run(2);
      await run(4);
      expect(post).toHaveBeenCalledTimes(1);
      await run(14, true);
      await run(16, true);
      await run(15);
      expect(post).toHaveBeenCalledTimes(1);
      expect((await run(17)).triggered).toBe(1);
      expect(post).toHaveBeenCalledTimes(2);
    } finally { await dispose(); }
  });

  it.each(['push', 'email'] as const)('does not replay an accepted %s when the event write fails', async method => {
    const { run, alert, post, dispose } = await subscription(method);
    try {
      vi.mocked(sendAzureEmail).mockClear();
      const provider = method === 'push' ? post : sendAzureEmail;
      vi.spyOn(alertStore, 'appendRiverAlertEvent').mockRejectedValueOnce(new Error('private error'));
      expect(await run()).toMatchObject({
        pushesSent: method === 'push' ? 1 : 0, emailsSent: method === 'email' ? 1 : 0,
        triggered: 0, uncertain: 1, recordingFailures: 1, pushFailures: 0, emailFailures: 0,
      });
      expect(provider).toHaveBeenCalledTimes(1);
      expect(await listRiverAlertEvents()).toHaveLength(0);
      const retry = await run();
      await run(13);
      expect(provider).toHaveBeenCalledTimes(1);
      expect(retry).toMatchObject({ triggered: 0, uncertain: 1 });
      expect(await getRiverAlertById(alert.id)).toMatchObject({ lastTriggeredAt: null, lastState: 'at_or_above_threshold' });
      expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('private error');
      await run(14, true);
      expect((await run(16, true)).resetToBelow).toBe(1);
      expect((await run(17)).triggered).toBe(1);
      expect(provider).toHaveBeenCalledTimes(2);
    } finally { await dispose(); }
  });

  it.each(['timeout', 'no_ticket', 'server_error'])('quarantines ambiguous %s responses across generations', async fault => {
    const { run, post, dispose } = await subscription();
    try {
      post.mockImplementationOnce(async () => {
        if (fault === 'timeout') throw new Error('transport interrupted');
        return fault === 'server_error' ? new Response(null, { status: 503 }) : Response.json({ data: { status: 'ok' } });
      });
      await run();
      await run(1);
      expect(post).toHaveBeenCalledTimes(1);
      expect(await listRiverAlertEvents()).toHaveLength(0);
    } finally { await dispose(); }
  });

  it.each([
    ['mixed tickets', [{ status: 'error' }, { status: 'ok', id: 'possibly-accepted' }]],
    ['contradictory ticket', { status: 'error', id: 'possibly-accepted' }],
    ['conflicting success', { status: 'ok', id: 'maybe', details: { error: 'InvalidCredentials' } }],
    ['blank id', { status: 'ok', id: '  ' }],
    ['non-string id', { status: 'ok', id: 123 }],
  ] as const)('quarantines %s without a second push on a new generation', async (_, data) => {
    const { run, post, alert, dispose } = await subscription();
    try {
      post.mockResolvedValueOnce(Response.json({ data }));
      const first = await run();
      await run(1);
      expect(post).toHaveBeenCalledTimes(1);
      expect(first).toMatchObject({ triggered: 0, uncertain: 1, pushFailures: 1 });
      expect(await listRiverAlertEvents()).toHaveLength(0);
      expect(await getRiverAlertById(alert.id)).toMatchObject({ attempt: { state: 'pending' } });
    } finally { await dispose(); }
  });

  it('limits the response body wait so a second crossing can still reach Expo before expiry', async () => {
    const { run, post, alert, dispose } = await subscription();
    try {
      await createRiverThresholdAlert({
        deliveryMethod: 'push', expoPushToken: 'ExponentPushToken[second]',
        riverSlug: river.slug, riverName: river.name, riverReach: river.reach, threshold: 'good',
        initialState: 'below_threshold', now: generatedAt,
      });
      const snapshot = fixture();
      snapshot.result.winterValidUntil = new Date(+now + 45_000).toISOString();
      vi.mocked(getStoredRiverDetailSnapshot).mockResolvedValue(snapshot);
      vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
      let reading!: () => void;
      const started = new Promise<void>(resolve => { reading = resolve; });
      let aborted = false;
      post.mockImplementationOnce(async (...args: unknown[]) => {
        const signal = (args[1] as RequestInit).signal!;
        const response = Response.json({});
        response.json = () => new Promise((resolve, reject) => {
          reading();
          const delayed = setTimeout(() => resolve({ data: { status: 'ok', id: 'late' } }), 120_000);
          signal.addEventListener('abort', () => {
            aborted = true;
            clearTimeout(delayed);
            reject(new Error('interrupted'));
          });
        });
        return response;
      });
      const evaluation = evaluateRiverAlerts();
      await started;
      await vi.advanceTimersByTimeAsync(10_000);
      if (!aborted) await vi.advanceTimersByTimeAsync(120_000);
      const stats = await evaluation;
      expect(post).toHaveBeenCalledTimes(2);
      expect(aborted).toBe(true);
      expect(stats).toMatchObject({ evaluated: 2, triggered: 1, uncertain: 1, pushFailures: 1 });
      expect(await getRiverAlertById(alert.id)).toMatchObject({ attempt: { state: 'pending' } });
      const [event] = await listRiverAlertEvents();
      expect(event.alertId).not.toBe(alert.id);
      expect(event.sentAt).toBe(new Date(+now + 10_000).toISOString());
      await run(1);
      expect(post).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
      await dispose();
    }
  });

  it.each(['quota', 'credentials'])('waits for a new generation after a definite %s rejection', async reason => {
    const { run, post, dispose } = await subscription();
    try {
      post.mockResolvedValueOnce(reason === 'quota' ? new Response(null, { status: 429 })
        : Response.json({ data: { status: 'error', details: { error: 'InvalidCredentials' } } }));
      expect((await run()).pushFailures).toBe(1);
      await run();
      expect(post).toHaveBeenCalledTimes(1);
      expect((await run(1)).triggered).toBe(1);
      expect(post).toHaveBeenCalledTimes(2);
    } finally { await dispose(); }
  });
});

describe('affirmative current alerts', () => {
  it('keeps a newly reviewed severe cold reading out of favorable alerts on a warm day', () => {
    const snapshot = fixture({}, river, 38);
    expect(snapshot.summary.winter).toMatchObject({ code: 'water', exclude: true });
    expect(snapshot.result.winterTrip?.representative).toBe(true);
    expect(snapshot.summary.score).toBeLessThanOrEqual(74);
    expect(eligibleTodayRoutes([snapshot.summary], area, now)).toHaveLength(0);
    expect(evaluateAlertSnapshot(armed, snapshot, now).status).not.toBe('trigger');
  });

  it.each([
    ['delaware-river-callicoon-narrowsburg', 37.58],
    ['delaware-river-port-jervis-milford', 39.38],
  ] as const)('keeps severe Delaware readings out of opt-in suggestions and alerts for %s', (slug, temperature) => {
    const route = listScoredRivers().find(r => r.slug === slug)!;
    const snapshot = fixture({}, route, temperature);
    expect(snapshot.result.winterTrip?.water?.waterTempF).toBe(temperature);
    expect(snapshot.summary.winter).toMatchObject({ code: 'water', exclude: true });
    expect(snapshot.summary.winter?.allowColdWaterTrip).toBeUndefined();
    expect(evaluateAlertSnapshot(armed, snapshot, now).status).not.toBe('trigger');
  });

  it('does not turn an outage at a reporting thermometer into a favorable alert', () => {
    const routes = listScoredRivers().filter(r => reviewedWaterStations[r.slug]);
    for (const route of routes) {
      const snapshot = fixture({}, route, null);
      const { summary, result } = snapshot;
      if (route.gaugeSource.siteId === '05458300') {
        expect(result.winterTrip?.waterUnavailable).toBeUndefined();
        continue;
      }
      expect(result.winterTrip?.waterUnavailable, route.slug).toBe(true);
      expect(summary.winter?.exclude, route.slug).toBe(true);
      expect(summary.winter?.allowColdWaterTrip, route.slug).toBeUndefined();
      expect(summary.readiness.status, route.slug).not.toBe('ready');
      expect(evaluateAlertSnapshot(armed, snapshot, now).status, route.slug).not.toBe('trigger');
    }
  });

  it('keeps the cold-water boundaries consistent across reviewed routes on a warm day', () => {
    const routes = listScoredRivers().filter(r => reviewedWaterStations[r.slug]);
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      for (const value of [39, 40, 40.01, 45, 50, 59.99, 60, 64.99, 65, 70]) {
        const { summary, result } = fixture({}, route, value);
        const context = route.slug + ' at ' + value;
        expect(result.winterTrip?.representative, context).toBe(true);
        if (route.gaugeSource.siteId === '04073500') {
          expect(result.winterTrip?.waterUnverified, context).toBe(true);
          expect(summary.winter?.exclude, context).toBe(true);
          expect(summary.winter?.allowColdWaterTrip, context).toBeUndefined();
          expect(summary.winter?.reason, context).toMatch(/unverified/i);
          expect(summary.winter?.code, context).toBe(value < 60 ? 'water' : value < 65 ? 'cold-water' : 'coverage');
          expect(summary.readiness.status, context).not.toBe('ready');
          continue;
        }
        if (value >= 65) {
          expect(summary.winter, context).toBeFalsy();
          continue;
        }
        expect(summary.score, context).toBeLessThanOrEqual(74);
        expect(summary.winter?.exclude, context).toBe(value < 60);
        expect(!!summary.winter?.allowColdWaterTrip, context).toBe(value > 40 && value < 60);
      }
    }
  });

  it('blocks the full two-sided ideal-gauge sweep at a forecast maximum of 20 mph', () => {
    const routes = listScoredRivers().filter(r => r.profile.thresholdModel === 'two-sided');
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      const snapshot = fixture({ next12hWindMphMax: 20 }, route);
      expect(snapshot.result.readiness.status, route.slug).toBe('skip');
      // The wind cap now puts even ideal gauges below Good. Low-confidence snapshots still skip evaluation.
      expect(snapshot.result.score, route.slug).toBeLessThanOrEqual(74);
      expect(['stay_below', 'skip'], route.slug).toContain(evaluateAlertSnapshot(armed, snapshot, now).status);
      expect(eligibleTodayRoutes([snapshot.summary], { ...route, maxTravelMinutes: 60 }, now), route.slug).toHaveLength(0);
    }
  });

  it.each([
    [{ next12hWindMphMax: 19 }, 'verify', /19 mph/],
    [{ next12hWindMphMax: 20 }, 'skip', /20 mph/],
    [{ next12hWindMphMax: 21 }, 'skip', /21 mph/],
    [{ temperatureF: 34, next12hWindMphMax: 21 }, 'skip', /21 mph/],
    [{ gustMph: 30 }, 'skip', /gusts.*30 mph/i],
    [{ windMph: 26, next12hWindMphMax: 6 }, 'skip', /26 mph/],
    [{ next12hGustMphMax: 38 }, 'skip', /gusts.*38 mph/i],
    [{ next12hStormRisk: true }, 'skip', /storm signal is present/i],
  ] as const)('respects %j through both serializers and transports', async (weather, status, reason) => {
    const snapshot = fixture(weather);
    const { result, summary } = snapshot;
    expect(result.readiness.status).toBe(status);
    expect(result.readiness.reason).toMatch(reason);
    expect(callStateForDecision(summary.rating, summary.readiness.status)).not.toBe('paddle');
    expect(eligibleTodayRoutes([summary], area, now)).toHaveLength(0);
    expect(initialAlertStateForSnapshot(snapshot, 'good', now)).toBe('below_threshold');
    expect(evaluateAlertSnapshot(armed, snapshot, now).status).not.toBe('trigger');
    vi.stubGlobal('fetch', vi.fn());
    for (const send of [sendRiverAlertPush, sendRiverAlertEmail]) {
      await expect(send({ alert: armed, snapshot, now })).rejects.toThrow('Alert blocked');
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [{ readiness: undefined }, 'readiness_unknown'],
    [{ readiness: { status: 'unknown' } }, 'readiness_unknown'],
    [{ readiness: { status: 'withheld' } }, 'readiness_withheld'],
    [{ confidence: { label: 'Low' } }, 'low_confidence'],
    [{ liveData: { overall: 'degraded' } }, 'snapshot_not_live'],
    [{ liveData: { overall: 'offline' } }, 'snapshot_not_live'],
    [{ generatedAt: '2026-06-12T13:00:00Z' }, 'stale_snapshot'],
    [{ winterValidUntil: generatedAt }, 'winter_expired'],
    [{ winter: { exclude: true } }, 'winter_excluded'],
  ] as const)('rejects %j even with a high score', (patch, reason) => {
    const snapshot = fixture();
    Object.assign(snapshot.result, patch);
    Object.assign(snapshot.summary, patch);
    if ('readiness' in patch) expect(callStateForDecision(snapshot.summary.rating, snapshot.summary.readiness?.status)).toBe('unavailable');
    expect(eligibleTodayRoutes([snapshot.summary], area, now)).toHaveLength(0);
    expect(evaluateAlertSnapshot(armed, snapshot, now)).toEqual({ status: 'skip', reason });
  });

  it.each(['email', 'push'] as const)('recovers exactly once under concurrent %s retries', async deliveryMethod => {
    const dir = await mkdtemp(join(tmpdir(), 'pt-test-'));
    try {
      vi.stubEnv('RIVER_ALERTS_CONTAINER_SAS_URL', undefined);
      vi.stubEnv('RIVER_ALERTS_DIR', dir);
      vi.stubEnv('ALERTS_EMAIL_PROVIDER', 'log');
      vi.spyOn(console, 'log').mockImplementation(() => {});
      vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: { status: 'ok', id: 'fake' } })));
      const blocked = fixture({ next12hWindMphMax: 20 });
      expect(blocked.result.score).toBe(74);
      expect(blocked.result.readiness.status).toBe('skip');
      const { alert } = await createRiverThresholdAlert({
        deliveryMethod, email: 'fixture@example.invalid', expoPushToken: 'ExponentPushToken[fake]',
        riverSlug: river.slug, riverName: river.name, riverReach: river.reach, threshold: 'good',
        initialState: initialAlertStateForSnapshot(blocked, 'good', now), now: generatedAt,
      });
      async function run(snapshot: ReturnType<typeof fixture> | null, hours = 0) {
        const date = new Date(now.getTime() + hours * 3600000);
        if (snapshot) {
          snapshot.generatedAt = snapshot.result.generatedAt = date.toISOString();
          snapshot.result.winterValidUntil = new Date(date.getTime() + 3600000).toISOString();
        }
        vi.mocked(getStoredRiverDetailSnapshot).mockResolvedValue(snapshot);
        return evaluateRiverAlerts({ now: date });
      }
      await run(blocked);
      expect(await getRiverAlertById(alert.id)).toMatchObject({ lastTriggeredAt: null, lastState: 'below_threshold' });
      expect(await listRiverAlertEvents()).toHaveLength(0);
      const ready = fixture();
      expect(eligibleTodayRoutes([ready.summary], area, now)).toHaveLength(1);
      const attempts = await Promise.all([run(ready), run(ready), run(ready)]);
      expect(attempts.reduce((sum, a) => sum + a.triggered, 0)).toBe(1);
      const [event] = await listRiverAlertEvents();
      expect(event.deliveryStatus).toBe(deliveryMethod === 'push' ? 'accepted' : 'simulated');
      if (deliveryMethod === 'push') await updateRiverAlertEvent(event.id, { deliveryStatus: 'unresolved' });
      await updateRiverAlert(alert.id, { lastState: 'below_threshold', lastTriggeredAt: null });
      expect((await run(ready)).triggered).toBe(0);
      await run(blocked, 13);
      await run(ready, 14);
      const low = fixture();
      low.result.rating = 'Fair';
      low.result.readiness.status = 'verify';
      await run(low, 15);
      expect(await run(null, 16)).toMatchObject({ listed: 1, evaluated: 0, snapshotFailures: 1, triggered: 0 });
      expect((await run(low, 17)).pendingRearm).toBe(1);
      expect((await run(low, 19)).resetToBelow).toBe(1);
      expect(await listRiverAlertEvents()).toHaveLength(1);
      expect(fetch).toHaveBeenCalledTimes(deliveryMethod === 'push' ? 1 : 0);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
