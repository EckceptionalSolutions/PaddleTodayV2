import { describe, expect, it } from 'vitest';
import { massachusettsDeerfieldDrywayRoutes, massachusettsDeerfieldLowerRoutes, massachusettsDeerfieldRoutes } from './massachusetts-deerfield';
import { rivers } from '../rivers';
import { auditRouteSafety } from '../../lib/route-safety-audit';

describe('Massachusetts Deerfield scored starter', () => {
  it('registers six direct-gauge public-access reaches', () => {
    expect(massachusettsDeerfieldRoutes).toHaveLength(6);
    expect(massachusettsDeerfieldRoutes.every(route => route.scoreEligibility === 'scored')).toBe(true);
    expect(massachusettsDeerfieldRoutes.every(route => rivers.some(candidate => candidate.slug === route.slug))).toBe(true);
    expect(massachusettsDeerfieldRoutes.every(route => route.gaugeSource?.siteId === '01168500')).toBe(true);
    expect(auditRouteSafety(massachusettsDeerfieldRoutes)).toEqual([]);
  });

  it('keeps the picnic landing below Zoar Gap and uses the corrected ramp on every shared reach', () => {
    for (const route of massachusettsDeerfieldRoutes) {
      if (route.slug.includes('fife-brook')) expect(route.logistics?.watchFor?.join(' ')).toContain('before the picnic area');
      if (route.slug.includes('zoar-picnic')) {
        const picnic = route.slug.endsWith('zoar-picnic') ? route.takeOut : route.putIn;
        expect(picnic).toMatchObject({ latitude: 42.65112, longitude: -72.95226 });
      }
      if (route.slug.endsWith('east-charlemont')) {
        expect(route.takeOut).toMatchObject({ latitude: 42.62136, longitude: -72.75498 });
      }
    }
  });

  it('registers the release-dependent Dryway segment with explicit endpoint and safety evidence', () => {
    expect(massachusettsDeerfieldDrywayRoutes).toHaveLength(1);
    expect(massachusettsDeerfieldDrywayRoutes[0].scoreEligibility).toBe('planning');
    expect(massachusettsDeerfieldDrywayRoutes[0].routeType).toBe('whitewater');
    expect(massachusettsDeerfieldDrywayRoutes[0].putIn?.latitude).toBeCloseTo(42.721936, 5);
    expect(massachusettsDeerfieldDrywayRoutes[0].takeOut?.latitude).toBeCloseTo(42.696041, 5);
    expect(auditRouteSafety(massachusettsDeerfieldDrywayRoutes)).toEqual([]);
  });

  it('registers the lower Deerfield direct-gauge section and mandatory dam portage', () => {
    expect(massachusettsDeerfieldLowerRoutes).toHaveLength(1);
    const [route] = massachusettsDeerfieldLowerRoutes;
    expect(route.scoreEligibility).toBe('scored');
    expect(route.gaugeSource?.siteId).toBe('01170000');
    expect(route.accessPoints?.map(point => point.id)).toEqual([route.slug + '-put-in', route.slug + '-take-out']);
    expect(route.logistics?.accessCaveats?.join(' ')).toMatch(/No. 2 Station portage is mandatory/);
    expect(route.safetyProfile?.safetyNotes?.join(' ')).toMatch(/river right above the No. 2 dam ropes/);
    expect(auditRouteSafety(massachusettsDeerfieldLowerRoutes)).toEqual([]);
  });
});
