import { describe, expect, it } from 'vitest';
import { listScoredRivers } from '../../lib/rivers';
import { auditRouteSafety } from '../../lib/route-safety-audit';
import { assessGauge } from '../../lib/scoring/gauge';
import { riverTripDetails } from '../river-trip-details';
import { pacificDayTrips } from './pacific-day-trips';

describe('Pacific day trips', () => {
  it.each([
    ['clackamas-river-barton-carver', '14210000', 650, 3000],
    ['mckenzie-river-hayden-armitage', '14165500', 900, 3000],
    ['mckenzie-river-hendricks-hayden', '14163900', 900, 3000],
    ['skykomish-river-sultan-lewis-street', '12134500', 1300, 4400],
    ['trinity-river-lewiston-indian-creek', '11525500', 700, 2000],
    ['trinity-river-lorenz-sky-ranch', '11525854', 300, 1200],
  ] as const)('scores %s on its own guide station and limits', (id, siteId, low, high) => {
    const route = listScoredRivers().find(r => r.id === id)!;
    expect(route.gaugeSource).toMatchObject({ provider: 'usgs', siteId, kind: 'direct', metric: 'discharge_cfs' });
    expect(route.profile).toMatchObject({ tooLow: low, tooHigh: high, thresholdModel: 'two-sided' });
    const band = (current: number) => assessGauge(route, {
      sourceId: route.gaugeSource.id, current, unit: 'cfs', trend: 'steady', gaugeSource: 'USGS',
      observedAt: '2026-12-20T15:00:00Z', delta24h: 0, changePercent24h: 0, recentSamples: [],
      gaugeHeightNow: null, dischargeNow: current, waterTempF: null, waterTempObservedAt: null, waterTempSource: null,
    }).band;
    expect(band(low - 1)).toBe('too-low');
    expect(band(high + 1)).toBe('too-high');
    if (id.startsWith('mckenzie-')) expect(band(1000)).toBe('ideal');

    const points = riverTripDetails[route.slug].accessPoints;
    expect(points).toMatchObject([{ ...route.putIn, mileFromStart: 0 }, route.takeOut]);
    expect(route.routeType).toBe(id === 'mckenzie-river-hayden-armitage' ? 'recreational' : 'whitewater');
  });

  it('passes the safety review and shares one Hayden landing between consecutive trips', () => {
    expect(auditRouteSafety(pacificDayTrips)).toEqual([]);
    const hayden = pacificDayTrips.find(r => r.id === 'mckenzie-river-hendricks-hayden')!.takeOut;
    expect(pacificDayTrips.find(r => r.id === 'mckenzie-river-hayden-armitage')!.putIn).toEqual(hayden);
  });
});
