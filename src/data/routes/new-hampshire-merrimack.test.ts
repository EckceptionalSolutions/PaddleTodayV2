import { sewall, everett } from '../merrimack-access';
import { describe, expect, it } from 'vitest';
import { newHampshireMerrimackRoutes } from './new-hampshire-merrimack';

describe('New Hampshire Merrimack River planning routes', () => {
  it('publishes public on-water access cards with explicit planning posture', () => {
    expect(newHampshireMerrimackRoutes).toHaveLength(4);
    for (const route of newHampshireMerrimackRoutes) {
      expect(route.state).toBe('New Hampshire');
      expect(route.scoreEligibility).toBe('planning');
      expect(route.gaugeSource).toMatchObject({ siteId: '01081500', kind: 'direct' });
      expect(route.accessPoints).toHaveLength(2);
      for (const point of route.accessPoints!) {
        if (/Allenstown residents|Lambert Park/.test(point.name)) {
          expect(point.name).toMatch(/Allenstown residents|water-entry edge/);
          continue;
        }
        const facility = [sewall, everett].find(p => p.name === point.name);
        expect(facility).toBeDefined();
        expect(point).toMatchObject(facility!);
      }
      if (route.accessPoints?.some((point) => point.name.includes('Allenstown residents'))) {
        expect(route.logistics?.accessCaveats?.some((note) => note.includes('current vehicle sticker'))).toBe(true);
      }
      expect(route.logistics?.campingClassification).toBe('nearby_basecamp');
      expect(route.safetyProfile?.hazards).toContain('dam');
      expect(route.sourceLinks?.length).toBeGreaterThanOrEqual(5);
    }
  });
});
