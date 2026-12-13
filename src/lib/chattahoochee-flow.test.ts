import { describe, expect, it } from 'vitest';
import { chattahoocheeGaugeZones, georgiaRoutes } from '../data/routes/georgia';
import { needsFlowRefresh } from '../../apps/mobile/src/lib/offline-flow-review';
import { conditionZoneIdForRiver } from './condition-zones';
import { scoreRiverCondition } from './scoring';

const byLaunch = [
  ['Abbotts Bridge', '02334653', 1],
  ['Medlock Bridge', '02335000', 2],
  ['Jones Bridge', '02335000', 1],
  ['Island Ford', '02335450', 1],
  ['Johnson Ferry', '02335815', 1],
  ['Powers Island', '02335815', 1],
] as const;

it('keeps the three NPS launch groups distinct even for retired itineraries', () => {
  const stations = (launch: string) => chattahoocheeGaugeZones.filter(row => row.launches.includes(launch)).map(row => row.station);
  expect(stations('Settles Bridge')).toEqual(['02334430']);
  expect(stations('McGinnis Ferry')).toEqual(['02334653']);
  expect(stations('Abbotts Bridge')).toEqual(['02334653']);
  expect(stations('Medlock Bridge')).toEqual(['02335000']);
  expect(stations('Jones Bridge')).toEqual(['02335000']);
  expect(stations('Garrard Landing')).toEqual(['02335000']);
});

describe.each(byLaunch)('Chattahoochee launch at %s', (launch, site, count) => {
  const routes = georgiaRoutes.filter(r => r.putIn?.name.startsWith(launch + ' public '));
  it('uses the NPS station throughout the guide and live links', () => {
    expect(routes).toHaveLength(count);
    for (const river of routes) {
      expect(river.gaugeSource).toMatchObject({ siteId: site, id: 'usgs-' + site, metric: 'discharge_cfs', unit: 'cfs', kind: 'direct' });
      expect(needsFlowRefresh(river.slug, undefined)).toBe(true);
      expect(needsFlowRefresh(river.slug, conditionZoneIdForRiver(river))).toBe(false);
      expect(river.statusText).toContain(site);
      expect(river.gaugeSource.detailUrl).toContain(site);
      expect(river.gaugeSource.hydrographUrl).toContain(site);
      expect(river.evidenceNotes.find(note => note.label === 'Direct live gauge')?.sourceUrl).toContain('sites=' + site);
      expect(new Set(JSON.stringify(river).match(/0233\d{4}/g))).toEqual(new Set([site]));
    }
  });

  it('applies the unguided limit as a recommendation without claiming a closure', () => {
    for (const river of routes) {
      const now = new Date('2026-07-05T12:00:00Z');
      const score = (current: number) => scoreRiverCondition({
        river, now, weather: null, winterPolicy: false,
        gauge: {
          sourceId: river.gaugeSource.id, observedAt: now.toISOString(), current, unit: 'cfs',
          trend: 'steady', delta24h: 0, changePercent24h: 0, recentSamples: [],
          gaugeHeightNow: null, dischargeNow: current, waterTempF: null,
          waterTempObservedAt: null, gaugeSource: 'USGS Water Data', waterTempSource: null,
        },
      });
      expect(score(3999).gaugeBand).not.toBe('too-high');
      for (const value of [4000, 4010, 5600]) {
        const result = score(value);
        expect(result.gaugeBand).toBe('too-high');
        expect(result.readiness.status).toBe('skip');
        expect(JSON.stringify(result)).not.toMatch(/river use is prohibited/i);
        expect(result.scoreBreakdown.riverQualityExplanation).toMatch(/recommend/i);
      }
    }
  });
});
