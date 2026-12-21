import { describe, expect, it } from 'vitest';
import { getRiverBySlug, listScoredRivers } from './rivers';
import { assessGauge } from './scoring/gauge';

describe('published gauge thresholds', () => {
  const scored = listScoredRivers();

  it.each([
    ['coosa-river-jordan-dam-corn-creek', '02411590'],
    ['coosa-river-corn-creek-gold-star', '02411590'],
    ['coosa-river-jordan-dam-gold-star', '02411590'],
    ['connecticut-river-turners-falls-bypass', '01170500'],
  ])('uses the discharge series and both documented limits for %s', (slug, siteId) => {
    const route = scored.find(r => r.slug === slug)!;
    expect(route.gaugeSource).toMatchObject({ provider: 'usgs', siteId, unit: 'cfs', metric: 'discharge_cfs' });
    expect(route.profile).toMatchObject({ tooLow: 2000, tooHigh: 10000, thresholdModel: 'two-sided' });
    const band = (current: number) => assessGauge(route, {
      sourceId: route.gaugeSource.id, current, unit: 'cfs', trend: 'steady', gaugeSource: 'USGS',
      observedAt: '2026-12-21T12:00:00Z', delta24h: 0, changePercent24h: 0, recentSamples: [],
      gaugeHeightNow: null, dischargeNow: current, waterTempF: null, waterTempObservedAt: null, waterTempSource: null,
    }).band;
    expect([1999, 2000, 5000, 10000, 10001].map(band)).toEqual([
      'too-low', 'low-shoulder', 'ideal', 'high-shoulder', 'too-high',
    ]);
  });

  it('keeps the downstream DuPage observation out of upstream scores', () => {
    const route = getRiverBySlug('west-branch-dupage-mcdowell-knoch-knolls')!;
    expect(route.scoreEligibility).toBe('planning');
    expect(route.gaugeSource).toMatchObject({ siteId: '05540130', metric: 'gage_height_ft', unit: 'ft' });
    expect(route.profile.tooLow ?? route.profile.idealMin).toBeUndefined();
    expect(scored.some(r => r.slug === route.slug)).toBe(false);
  });

  it('never publishes a high value that the minimum-only scorer ignores', () => {
    const ignored = scored.filter(({ profile: p }) => p.thresholdModel === 'minimum-only'
      && p.tooHigh != null && !p.floodAtHigh && !p.recommendedMaxExclusive && !p.upperLimitSource);
    expect(ignored.map(r => r.slug)).toEqual([]);
  });
});
