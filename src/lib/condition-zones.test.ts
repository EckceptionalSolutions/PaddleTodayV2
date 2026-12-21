import { describe, expect, it } from 'vitest';
import { getRiverBySlug } from './rivers';
import { conditionZoneIdForRiver } from './condition-zones';

const base = {
  riverId: 'cedar-river',
  name: 'Cedar River',
  gaugeSource: { provider: 'usgs' as const, siteId: '05457700', metric: 'discharge_cfs' as const },
  profile: {
    thresholdModel: 'two-sided' as const,
    idealMin: 400,
    idealMax: 600,
    tooLow: 200,
    tooHigh: 1200,
    rainfallSensitivity: 'medium' as const,
    seasonMonths: [4, 5, 6, 7, 8, 9],
  },
};

describe('condition zones', () => {
  it('keeps the Ponca launch check separate from Pruitt-only trips', () => {
    const trip = getRiverBySlug('buffalo-river-ponca-hasty')!;
    expect(conditionZoneIdForRiver(trip)).not.toBe(conditionZoneIdForRiver({ ...trip, slug: 'buffalo-river-erbie-hasty' }));
  });

  it('distinguishes a legal closure, a recommendation and an ordinary upper shoulder', () => {
    const prior = conditionZoneIdForRiver(base);
    expect(prior).toBe('cedar-river::usgs:05457700:discharge_cfs:two-sided:400:600:200:1200:medium::::4,5,6,7,8,9');
    const zone = (flags: object) => conditionZoneIdForRiver({ ...base, profile: { ...base.profile, ...flags } });
    expect(zone({ tooHighInclusive: false, recommendedMaxExclusive: false })).toBe(prior);
    expect(new Set([prior, zone({ tooHighInclusive: true }), zone({ recommendedMaxExclusive: true })]).size).toBe(3);
  });

  it('groups routes with the same water-condition model', () => {
    expect(conditionZoneIdForRiver(base)).toBe(conditionZoneIdForRiver({ ...base, name: 'Cedar River reach 2' }));
  });

  it('keeps thermometer policy scoped to the reviewed reach and series', () => {
    const key = (slug: string) => conditionZoneIdForRiver(getRiverBySlug(slug)!);
    expect(conditionZoneIdForRiver({ ...base, slug: 'untested-reach' })).toBe(conditionZoneIdForRiver(base));
    expect(key('rice-creek-peltier-to-long-lake')).toContain('::thermometer-v1:usgs-05288580:active');
    expect(key('cedar-river-cedar-bend-three-rivers')).toContain('::thermometer-v1:usgs-05458300:historical');
    expect(key('cedar-river-three-rivers-kohlmann')).toContain('::thermometer-v1:usgs-05458300:historical');
  });

  it('separates routes when the gauge or threshold changes', () => {
    expect(conditionZoneIdForRiver(base)).not.toBe(
      conditionZoneIdForRiver({ ...base, gaugeSource: { ...base.gaugeSource, siteId: '05458000' } }),
    );
    expect(conditionZoneIdForRiver(base)).not.toBe(
      conditionZoneIdForRiver({ ...base, profile: { ...base.profile, idealMax: 900 } }),
    );
  });
});
