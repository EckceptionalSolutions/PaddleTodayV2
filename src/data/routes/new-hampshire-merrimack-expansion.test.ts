import { boscawen, intervale, riverland, sewall } from '../merrimack-access';
import { describe, expect, it } from 'vitest';
import { auditRouteSafety } from '../../lib/route-safety-audit';
import { publicRivers } from '../rivers';
import { newHampshireMerrimackExpansionRoutes } from './new-hampshire-merrimack-expansion';

describe('New Hampshire Merrimack expansion routes', () => {
  it('publishes distinct planning cards with reviewed access and safety metadata', () => {
    expect(newHampshireMerrimackExpansionRoutes).toHaveLength(11);
    const reviewed = newHampshireMerrimackExpansionRoutes.filter(route => route.safetyProfile?.reviewStatus === 'reviewed');
    expect(reviewed).toHaveLength(5);
    for (const route of reviewed) {
      expect(publicRivers.some((candidate) => candidate.id === route.id)).toBe(true);
      expect(route.state).toBe('New Hampshire');
      expect(route.scoreEligibility).toBe('planning');
      expect(route.gaugeSource).toMatchObject({ siteId: '01081500', kind: 'proxy' });
      expect(route.accessPoints).toHaveLength(2);
      for (const point of route.accessPoints!) {
        if (point.name.includes('Bow / PSNH') || point.name.includes('Lambert Park')) {
          expect(point.name).toContain('water-entry edge');
          continue;
        }
        const facility = [boscawen, intervale, riverland, sewall].find(p => p.name === point.name);
        expect(facility).toBeDefined();
        expect(point).toMatchObject(facility!);
      }
      expect(route.logistics?.campingClassification).toBe('nearby_basecamp');
      expect(route.safetyProfile?.reviewStatus).toBe('reviewed');
      expect(auditRouteSafety([route])).toEqual([]);
    }
  });
});
