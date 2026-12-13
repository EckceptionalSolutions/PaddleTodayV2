import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { callStateForDecision } from '@paddletoday/api-contract';
import { listScoredRivers } from './rivers';
import { reviewedWaterStations } from '../data/winter-evidence';
import { scoreRiverCondition } from './scoring';
import { serializeDetailResult, serializeSummaryResult } from './api-contract';
import { updateRiverAlert, updateRiverAlertEvent, createRiverThresholdAlert, getRiverAlertById, listRiverAlertEvents, type RiverThresholdAlert } from './alerts';
import { getStoredRiverDetailSnapshot, type RiverDetailSnapshot } from './river-snapshots';
import { initialAlertStateForSnapshot } from './alert-policy';
import { evaluateAlertSnapshot, evaluateRiverAlerts } from './alert-evaluator';
import { eligibleTodayRoutes } from './area-notification-evaluator';
import { sendRiverAlertEmail } from './alert-email';
import { sendRiverAlertPush } from './alert-push';
import type { WeatherSnapshot } from './types';

vi.mock('./river-snapshots', () => ({ getStoredRiverDetailSnapshot: vi.fn() }));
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
  const current = route.profile.thresholdModel === 'minimum-only'
    ? (route.profile.idealMin ?? route.profile.tooLow) * 1.1
    : (route.profile.idealMin + route.profile.idealMax) / 2;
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
  return { generatedAt, result: serializeDetailResult(score), summary: serializeSummaryResult(score) };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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
      expect(evaluateAlertSnapshot(armed, snapshot, now).status, route.slug).toBe('skip');
      expect(eligibleTodayRoutes([snapshot.summary], { ...route, maxTravelMinutes: 60 }, now), route.slug).toHaveLength(0);
    }
  });

  it.each([
    [{ next12hWindMphMax: 19 }, 'verify', /19 mph/],
    [{ next12hWindMphMax: 20 }, 'skip', /20 mph/],
    [{ next12hWindMphMax: 21 }, 'skip', /21 mph/],
    [{ temperatureF: 34, next12hWindMphMax: 21 }, 'skip', /21 mph/],
    [{ gustMph: 30 }, 'skip', /gusts.*30 mph/i],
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
      expect(blocked.result.score).toBe(85);
      const { alert } = await createRiverThresholdAlert({
        deliveryMethod, email: 'fixture@example.invalid', expoPushToken: 'ExponentPushToken[fake]',
        riverSlug: river.slug, riverName: river.name, riverReach: river.reach, threshold: 'good',
        initialState: initialAlertStateForSnapshot(blocked, 'good', now), now: generatedAt,
      });
      async function run(snapshot: RiverDetailSnapshot | null, hours = 0) {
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
      expect(await run(null, 16)).toMatchObject({ snapshotFailures: 1, triggered: 0 });
      expect((await run(low, 17)).pendingRearm).toBe(1);
      expect((await run(low, 19)).resetToBelow).toBe(1);
      expect(await listRiverAlertEvents()).toHaveLength(1);
      expect(fetch).toHaveBeenCalledTimes(deliveryMethod === 'push' ? 1 : 0);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
