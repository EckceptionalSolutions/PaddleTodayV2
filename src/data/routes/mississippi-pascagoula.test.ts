import { describe, expect, it } from 'vitest';
import { mississippiPascagoulaRoutes } from './mississippi-pascagoula';

describe('Mississippi Pascagoula River planning routes', () => {
  it('keeps the five Highway 26 records separate from the seven reviewed ramp pairs', () => {
    expect(mississippiPascagoulaRoutes).toHaveLength(12);
    expect(new Set(mississippiPascagoulaRoutes.map((route) => route.id)).size).toBe(12);
    const bridges = mississippiPascagoulaRoutes.filter(route => route.id.includes('hwy26'));
    expect(bridges).toHaveLength(5);
    for (const route of mississippiPascagoulaRoutes) {
      expect(route.state).toBe('Mississippi');
      expect(route.riverId).toBe('pascagoula-river-mississippi');
      expect(route.scoreEligibility).toBe('planning');
      expect(route.gaugeSource).toMatchObject({ siteId: '02479310', kind: 'direct' });
      expect(route.safetyProfile?.reviewStatus).toBe(bridges.includes(route) ? 'needs_review' : 'reviewed');
      expect(route.logistics?.campingClassification).toBe('nearby_basecamp');
      expect(route.accessPoints).toHaveLength(2);
      const landings = route.accessPoints?.filter(point => point.name.toLowerCase().includes('water-entry edge'));
      expect(landings).toHaveLength(bridges.includes(route) ? 1 : 2);
      if (bridges.includes(route)) expect(route.summary).toContain('could not verify a public landing');
      expect(route.sourceLinks.length).toBeGreaterThanOrEqual(7);
    }
  });
});
