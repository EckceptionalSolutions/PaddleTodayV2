import { expect, it } from 'vitest';
import { fullRouteDistanceMiles, paddleTimeBucketForRoute, routeAccessPoints, routeMatchesPaddleFilters } from '@paddletoday/api-contract';
import { routeAccessReviewHolds } from '../data/route-access-review-holds';
import { listAllRiversForAudit, listRivers, WITHHELD_ROUTE_SLUGS } from './rivers';
import { distanceReview } from './route-estimate-review';

it('retains conflicting source measurements for review without recommending them publicly', () => {
  const published = new Map(listRivers().map(route => [route.slug, route]));
  const conflicts = listAllRiversForAudit().filter(route => distanceReview.has(route.slug));
  expect(conflicts).toHaveLength(15);
  for (const source of conflicts) {
    const route = published.get(source.slug);
    expect(source.accessPoints).toHaveLength(2);
    expect(source.scoreEligibility).toBe('planning');
    expect(fullRouteDistanceMiles(source)).toBeGreaterThan(0);
    if (WITHHELD_ROUTE_SLUGS.has(source.slug)) {
      // The Canton access correction ships independently of the measurement holds.
      expect(source.slug).toBe('grass-river-pyrites-canton');
      expect(routeAccessReviewHolds[source.slug]).toContain('below the village');
      expect(route).toBeUndefined();
      continue;
    }
    if (!route) throw new Error('Unexplained catalog removal: ' + source.slug);
    expect(routeAccessPoints(route).map(point => point.id)).toEqual(routeAccessPoints(source).map(point => point.id));
    expect(fullRouteDistanceMiles(route)).toBeNull();
    expect(paddleTimeBucketForRoute(route)).toBe('');
    expect(routeMatchesPaddleFilters(route, { paddleLength: 'under-5' })).toBe(false);
    expect(route.summary).toContain('mapped endpoints');
    expect(route.summary).not.toMatch(/\d+(?:\.\d+)?[- ](?:river )?miles?\b/);
    expect(route.logistics?.distanceLabel).toBe('Distance under review');
  }
});

it('never substitutes an on-water turnaround for the return landing', () => {
  const published = new Map(listRivers().map(route => [route.slug, route]));
  for (const slug of [
    'south-branch-black-river-south-lake-out-and-back',
    'piseco-outlet-route-10-west-branch-out-and-back',
    'miami-river-lewey-lake-out-and-back',
  ]) {
    const route = published.get(slug)!;
    expect(routeAccessPoints(route)).toHaveLength(1);
    expect(fullRouteDistanceMiles(route)).toBeNull();
  }
});
