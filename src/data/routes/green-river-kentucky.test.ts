import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getRiverGroupById, listScoredRivers } from '../../lib/rivers';
import { auditRouteSafety } from '../../lib/route-safety-audit';
import { assessGauge } from '../../lib/scoring/gauge';
import { riverTripDetails } from '../river-trip-details';

describe('Kentucky Green River trips', () => {
  it.each([
    ['green-river-greensburg-city-ramp-glenview-road', '03306500', 1, 1.75, 13.7],
    ['green-river-brownsville-lock-dam-5', '03311513', 18, 19.5, 12],
    ['green-river-honakers-ferry-woodbury', '03315500', 4, 6, 17.75],
  ] as const)('uses the local stage and both reviewed ramps for %s', (id, siteId, low, high, miles) => {
    const route = listScoredRivers().find(r => r.id === id)!;
    expect(getRiverGroupById('green-river-kentucky')?.routes.map(r => r.id)).toContain(id);
    expect(auditRouteSafety([route])).toEqual([]);
    expect(route.profile.requiredAccessCheck).toBeTruthy();
    expect(route.gaugeSource).toMatchObject({ siteId, kind: 'direct', metric: 'gage_height_ft', unit: 'ft' });
    const band = (current: number) => assessGauge(route, {
      sourceId: route.gaugeSource.id, current, unit: 'ft', trend: 'steady', gaugeSource: 'USGS',
      observedAt: '2026-12-29T18:00:00Z', delta24h: 0, changePercent24h: 0, recentSamples: [],
      gaugeHeightNow: current, dischargeNow: null, waterTempF: null, waterTempObservedAt: null, waterTempSource: null,
    }).band;
    expect([low - 0.01, low, high, high + 0.01].map(band)).toEqual(['too-low', 'ideal', 'ideal', 'too-high']);

    checkTrack(id, miles);
  });

  it.each([
    ['green-river-morgantown-cromwell', '03315500', 9.6],
    ['green-river-cromwell-highview-hill', '03315850', 3],
    ['green-river-highview-hill-reeds-ferry', '03315850', 6.3],
  ] as const)('keeps %s public with proxy context and no daily score', (id, siteId, miles) => {
    const route = getRiverGroupById('green-river-kentucky')!.routes.find(r => r.id === id)!;
    expect(route.scoreEligibility).toBe('planning');
    expect(route.gaugeSource).toMatchObject({ siteId, kind: 'proxy', unit: 'ft' });
    expect(listScoredRivers().some(r => r.id === id)).toBe(false);
    expect(auditRouteSafety([route])).toEqual([]);
    for (const key of ['tooLow', 'idealMin', 'idealMax', 'tooHigh'] as const) {
      expect(route.profile[key]).toBeUndefined();
    }
    checkTrack(id, miles);
  });

  it('keeps the lower river shuttle points consistent between trips', () => {
    const middle = riverTripDetails['green-river-cromwell-highview-hill'];
    expect(riverTripDetails['green-river-morgantown-cromwell'].takeOut).toEqual(middle.putIn);
    expect(riverTripDetails['green-river-highview-hill-reeds-ferry'].putIn).toEqual(middle.takeOut);
  });

  function checkTrack(id: string, miles: number) {
    const { putIn, takeOut, accessPoints } = riverTripDetails[id];
    expect(accessPoints).toMatchObject([{ ...putIn, mileFromStart: 0 }, { ...takeOut, mileFromStart: miles }]);
    const track = JSON.parse(readFileSync('public/data/canonical-river-geometries/routes/' + id + '.json', 'utf8'));
    expect(track.geometry.coordinates).toHaveLength(1);
    const [line] = track.geometry.coordinates;
    expect(line[0]).toEqual([putIn.longitude, putIn.latitude]);
    expect(line.at(-1)).toEqual([takeOut.longitude, takeOut.latitude]);
  }
});
