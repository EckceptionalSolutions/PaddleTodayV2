import { readFileSync } from 'node:fs';
import { suwanneeLeg } from '@paddletoday/api-contract';
import { availableGpxSegments } from '../../lib/gpx-segments';
import { shuttleDirections, accessDirectionsHref } from '../../lib/trip-actions';
import { describe, expect, it } from 'vitest';
import { floridaSuwanneeRoutes } from './florida-suwannee';
import { rivers } from '../rivers';
import { auditRouteSafety } from '../../lib/route-safety-audit';

describe('Florida Suwannee starter routes', () => {
  it('connects the White Springs overnight legs at the same river-only camp landing', () => {
    const firstDay = rivers.find(route => route.id === 'suwannee-river-wayside-woods-ferry');
    const secondDay = rivers.find(route => route.id === 'suwannee-river-woods-ferry-spirit');
    expect(firstDay?.putIn?.name).toContain('Wayside Park');
    expect(firstDay?.takeOut).toEqual(secondDay?.putIn);
    expect(firstDay?.accessPoints?.map(point => point.mileFromStart)).toEqual([0, 2.7, 13]);
    expect(firstDay?.logistics?.campingClassification).toBe('endpoint_campground');
    expect(firstDay?.logistics?.shuttle).toContain('no guest vehicle access');
  });

  it('keeps the scored trail reaches on direct White Springs stage telemetry', () => {
    expect(floridaSuwanneeRoutes).toHaveLength(46);
    expect(floridaSuwanneeRoutes.every(route => route.scoreEligibility === 'scored')).toBe(true);
    expect(floridaSuwanneeRoutes.every(route => route.gaugeSource?.siteId === '02315500')).toBe(true);
    expect(floridaSuwanneeRoutes.every(route => rivers.some(candidate => candidate.id === route.id))).toBe(true);
    expect(auditRouteSafety(floridaSuwanneeRoutes)).toEqual([]);
  });
});

it('offers a connected GPX and suppresses road directions to camp landings', () => {
  for (const river of rivers.filter(r => suwanneeLeg(r.slug))) {
    const { slug, putIn, takeOut } = river;
    const leg = suwanneeLeg(slug)!;
    const feature = JSON.parse(readFileSync('public/data/canonical-river-geometries/routes/' + slug + '.json', 'utf8'));
    expect(availableGpxSegments(river, feature), slug).toContainEqual([slug + '-put-in', slug + '-take-out']);
    expect(!!accessDirectionsHref(putIn)).toBe(!leg.fromCamp);
    expect(!!accessDirectionsHref(takeOut)).toBe(!leg.toCamp);
    expect(!!shuttleDirections(putIn, takeOut).google).toBe(!leg.fromCamp && !leg.toCamp);
    expect(!!river.accessPoints?.at(-1)?.noVehicleAccess).toBe(leg.toCamp);
    expect(!!river.accessPoints?.[0].noVehicleAccess).toBe(leg.fromCamp);
  }
});
