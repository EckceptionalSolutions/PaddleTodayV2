import { afterEach, expect, it, vi } from 'vitest';
import { fetchGaugeReadingWithFallback, listScoredRivers } from './rivers';
import { gaugeAuthority, gaugeCacheKey } from './gauge-compatibility';
import { serializeDetailResult, serializeSummaryResult, serializeWeekendSummaryResult } from './api-contract';
import { detailFromSummaryItem } from './snapshot-summary-fallback';
import { scoreRiverCondition } from './scoring';
import { conditionZoneIdForRiver } from './condition-zones';
import { compactMobileCondition } from './mobile-discovery';
import { gaugeBandVisualModel } from './gauge-band-visual';
import { alertSnapshotIneligibility } from './alert-policy';
import { plannerConditions } from '../server/planner-catalog';
import type { GaugeReading, RiverGaugeSource, WeatherSnapshot } from './types';

const routes = listScoredRivers().filter(r => r.fallbackGaugeSources?.length);
const ontario = routes.find(r => r.slug === 'kickapoo-river-highway-131-ontario')!;
const now = new Date('2026-06-12T16:00:00Z');
const generatedAt = now.toISOString();
const reading = (s: RiverGaugeSource, hours = 0): GaugeReading => ({
  sourceId: s.id, gaugeSource: s.provider, current: s.unit === 'ft' ? 9 : 300, unit: s.unit,
  observedAt: new Date(+now - hours * 3600000).toISOString(), trend: 'unknown',
  recentSamples: [], delta24h: null, changePercent24h: null, gaugeHeightNow: null,
  dischargeNow: null, waterTempF: null, waterTempObservedAt: null, waterTempSource: null,
});
afterEach(() => vi.unstubAllGlobals());

it('keeps every unreviewed alternate off the threshold scale and restores primary data', async () => {
  expect(routes.length).toBeGreaterThanOrEqual(63);
  for (const river of routes) {
    const primary = river.gaugeSource;
    const legacy = { ...river, fallbackGaugeSources: undefined };
    expect(conditionZoneIdForRiver(river)).not.toBe(conditionZoneIdForRiver(legacy));
    for (const source of river.fallbackGaugeSources!) {
      const gauge = await fetchGaugeReadingWithFallback(river, async s => s === source ? reading(s) : null, +now);
      const result = scoreRiverCondition({ river, gauge, weather: null, now });
      expect(result.gaugeBand, river.slug).toBe('unavailable');
      expect(result.readiness.status).toBe('withheld');
      expect(result.gauge).toBeNull();
      const context = { siteId: source.siteId, provider: source.provider, unit: source.unit, observedAt: generatedAt, reason: 'incompatible' };
      const summary = serializeSummaryResult(result);
      const detail = serializeDetailResult(result);
      expect(detail.gaugeContext).toMatchObject(context);
      expect(detailFromSummaryItem(summary).gaugeContext).toMatchObject(context);
      expect(detailFromSummaryItem(summary).summaryGaugeNow).toBeUndefined();
      expect(compactMobileCondition(summary).gaugeContext).toMatchObject(context);
      expect(serializeWeekendSummaryResult(result)).toBeNull();
      expect(gaugeBandVisualModel(detail)).toBeNull();
      expect(alertSnapshotIneligibility({ result: detail, generatedAt }, now)).toBe('unscored_gauge');
      const restored = await fetchGaugeReadingWithFallback(river, async s => reading(s), +now);
      expect(restored?.sourceId).toBe(primary.id);
      expect(scoreRiverCondition({ river, gauge: restored, weather: null, now }).gaugeBand).not.toBe('unavailable');
    }
  }
});

it('retains weather hazards and tells the planner that Ontario stage has no flow authority', async () => {
  const weather = { observedAt: generatedAt, temperatureF: 72, next12hStormRisk: true,
    timeZone: 'America/Chicago', todayHourly: [], rainTimingLabel: 'None' } as WeatherSnapshot;
  const result = serializeDetailResult(scoreRiverCondition({
    river: ontario, gauge: reading(ontario.fallbackGaugeSources![0]), weather, now,
  }));
  expect(result.gaugeContext).toMatchObject({ current: 9, unit: 'ft', siteId: '05407468' });
  expect(JSON.stringify(result)).not.toContain('93 ft');
  expect(result.checklist.some(i => i.status === 'skip' && i.detail.includes('Storm signal is present'))).toBe(true);
  vi.stubGlobal('fetch', async () => Response.json({ generatedAt, result, snapshotStatus: 'live' }));
  expect(await plannerConditions(14322)(ontario.slug)).toEqual({
    status: 'unavailable', accessBlock: expect.stringContaining('Wait for current flow'),
  });
});

it('requires matching stage datum, authority, metric and site and continues past context to a reviewed alias', async () => {
  const primary = { ...ontario.fallbackGaugeSources![0], datum: 'test-reference' };
  const alias = { ...primary, id: 'reviewed-alias', sameSeriesAs: primary.id };
  const river = { ...ontario, gaugeSource: primary, fallbackGaugeSources: [ontario.gaugeSource, alias] };
  const found = await fetchGaugeReadingWithFallback(river, async s => s === primary ? null : reading(s), +now);
  expect(found?.sourceId).toBe(alias.id);
  for (const patch of [{ siteId: 'other' }, { datum: undefined }, { datum: 'different' }, { sameSeriesAs: undefined }]) {
    const other = { ...river, fallbackGaugeSources: [{ ...alias, ...patch }] };
    expect(gaugeAuthority(other, found!, +now).state).toBe('incompatible');
    expect(gaugeCacheKey(other)).not.toBe(gaugeCacheKey(river));
  }
  expect(gaugeAuthority(river, reading(primary, -2), +now).state).toBe('invalid');
});

it('labels stale primary history and expires it without producing a forecast', () => {
  const score = (hours: number) => scoreRiverCondition({
    river: ontario, gauge: reading(ontario.gaugeSource, hours), now, weather: null,
  });
  expect(score(4)).toMatchObject({ readiness: { status: 'withheld' }, gaugeBandLabel: 'Historical reading only' });
  expect(serializeWeekendSummaryResult(score(4))).toBeNull();
  expect(score(48)).toMatchObject({ gauge: null, readiness: { status: 'withheld' } });
});

it('carries a summary gauge into compact group evidence without manufacturing a raw reading', () => {
  const result = scoreRiverCondition({ river: ontario, gauge: reading(ontario.gaugeSource), weather: null, now });
  const summary = serializeSummaryResult(result);
  expect(summary.summary.gaugeNow).toMatch(/300 cfs|9 ft/);
  const group = detailFromSummaryItem(summary);
  expect(group.summaryGaugeNow).toEqual(summary.summary.gaugeNow);
  expect(group.gaugeObservedAt).toBe(generatedAt);
  expect(group.gauge).toBeNull();
});
