import { describe, expect, it } from 'vitest';

import { getRoutePreviewPhoto } from '../data/route-gallery';
import { routeAccessReviewHolds } from '../data/route-access-review-holds';
import { publicRivers } from '../data/rivers';
import { isRouteGeometryHeld } from './route-geometry-review-holds.js';
import { getRiverBySlug, listAllRiversForAudit, WITHHELD_ROUTE_SLUGS } from './rivers';

describe('catalog presentation completeness', () => {
  const routes = listAllRiversForAudit();

  it('keeps safety, camping, and gallery context present for every route', () => {
    expect(routes.length).toBeGreaterThan(0);

    for (const route of routes) {
      // An unresolved safety review must be quarantined at every publication boundary.
      if (route.safetyProfile?.reviewStatus === 'needs_review') {
        expect(routeAccessReviewHolds[route.slug], route.id).toBeTruthy();
        expect(WITHHELD_ROUTE_SLUGS.has(route.slug), route.id).toBe(true);
        expect(isRouteGeometryHeld(route.slug), route.id).toBe(true);
        expect(publicRivers.some(r => r.slug === route.slug), route.id).toBe(false);
        expect(getRiverBySlug(route.slug), route.id).toBeUndefined();
      } else {
        expect(route.safetyProfile?.reviewStatus, route.id).toBe('reviewed');
      }
      expect(route.safetyProfile?.hazards.length, route.id).toBeGreaterThan(0);
      expect(route.safetyProfile?.safetyNotes.length, route.id).toBeGreaterThan(0);
      expect(route.logistics?.camping, route.id).toBeTruthy();
      expect(route.logistics?.campingClassification, route.id).toBeTruthy();

      const preview = getRoutePreviewPhoto(route);
      expect(preview.isPlaceholder, route.id).toBe(false);
      expect(preview.src, route.id).toBeTruthy();
      expect(preview.alt, route.id).toBeTruthy();
    }
  });
});
