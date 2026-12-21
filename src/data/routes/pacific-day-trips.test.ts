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
    ['sandy-river-dabney-lewis-clark', '14142500', 1200, 3000],
    ['molalla-river-meadowbrook-wagon-wheel', '14200000', 1000, 2000],
    ['tuolumne-river-ceres-neece', '11289650', 200, 1500],
    ['tuolumne-river-neece-riverdale', '11289650', 200, 1500],
    ['wenatchee-river-lake-wenatchee-plain', '12457000', 1200, 5000],
    ['wenatchee-river-cashmere-monitor', '12462500', 1500, 5000],
    ['luckiamute-river-helmick-paddle-access', '14190500', 400, 2000],
    ['chetco-river-south-fork-loeb', '14400000', 400, 800],
    ['mad-river-carlson-mad-river-beach', '11481000', 400, 2000],
    ['merced-river-stoneman-sentinel', '11266500', 200, 1200],
    ['methow-river-carlton-mcfarland', '12449950', 2000, 5000],
    ['north-santiam-river-stayton-buell-miller', '14184100', 1000, 2000],
    ['north-santiam-river-buell-miller-greens', '14184100', 1000, 2000],
    ['alsea-river-mill-creek-salmonberry', '14306500', 500, 2000],
    ['john-day-river-service-creek-twickenham', '14046500', 1500, 7000],
    ['sacramento-river-jellys-ferry-bend-bridge', '11377100', 5000, 20000],
    ['middle-fork-snoqualmie-river-tanner-three-forks', '12141300', 800, 1800],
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
    const recreational = [
      'sacramento-river-jellys-ferry-bend-bridge',
      'north-santiam-river-stayton-buell-miller', 'north-santiam-river-buell-miller-greens',
      'mckenzie-river-hayden-armitage', 'sandy-river-dabney-lewis-clark', 'molalla-river-meadowbrook-wagon-wheel',
      'tuolumne-river-ceres-neece', 'tuolumne-river-neece-riverdale',
      'luckiamute-river-helmick-paddle-access', 'mad-river-carlson-mad-river-beach', 'merced-river-stoneman-sentinel',
    ].includes(id);
    expect(route.routeType).toBe(recreational ? 'recreational' : 'whitewater');
    expect(route.safetyProfile?.hazards.includes('whitewater')).toBe(!recreational);
  });

  it('shares the Hess Road ramp and keeps the gate check on the Greens Bridge trip', () => {
    const [upper, lower] = pacificDayTrips.filter(r => r.riverId === 'north-santiam-river-oregon');
    expect(upper.takeOut).toEqual(lower.putIn);
    expect(upper.profile.requiredAccessCheck).toBeUndefined();
    expect(lower.profile.requiredAccessCheck).toContain('Greens Bridge');
    expect(pacificDayTrips.find(r => r.riverId === 'john-day-river-oregon')?.profile.requiredAccessCheck).toContain('permit');
  });

  it('uses the same concrete ramp for both Modesto trips', () => {
    const upstream = pacificDayTrips.find(r => r.id === 'tuolumne-river-ceres-neece')!;
    const downstream = pacificDayTrips.find(r => r.id === 'tuolumne-river-neece-riverdale')!;
    expect(upstream.takeOut).toEqual(downstream.putIn);
    expect(upstream.gaugeSource.siteId).toEqual(downstream.gaugeSource.siteId);
  });

  it('passes the safety review and shares one Hayden landing between consecutive trips', () => {
    expect(auditRouteSafety(pacificDayTrips)).toEqual([]);
    const hayden = pacificDayTrips.find(r => r.id === 'mckenzie-river-hendricks-hayden')!.takeOut;
    expect(pacificDayTrips.find(r => r.id === 'mckenzie-river-hayden-armitage')!.putIn).toEqual(hayden);
  });
});
