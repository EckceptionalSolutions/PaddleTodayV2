import { readFileSync } from 'node:fs';
import { acceptsRouteGeometry, routeGeometryReviewHolds } from '../../lib/route-geometry-review-holds.js';
import { describe, expect, it } from 'vitest';
import { montanaBitterrootRoutes } from './montana-bitterroot';

describe('Montana Bitterroot expansion', () => {
  it('keeps outdated channels off maps and warns about saved tracks', () => {
    const slugs = new Set(montanaBitterrootRoutes.map(route => route.slug));
    for (const route of montanaBitterrootRoutes) {
      const notice = routeGeometryReviewHolds.get(route.slug);
      expect(notice).toContain('Discard saved tracks');
      expect(route.embedAccessNotice?.message).toBe(notice);
      expect(route.safetyProfile?.safetyNotes).toContain(notice);
      expect(route.putIn?.name).not.toContain('water-entry edge');
      expect(route.takeOut?.name).not.toContain('water-entry edge');
      expect(acceptsRouteGeometry(route.slug, { properties: { fullRouteReviewedOn: '2026-12-28' } })).toBe(false);
      const file = 'public/data/canonical-river-geometries/routes/' + route.slug + '.json';
      expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
        geometry: null, properties: { geometryReviewStatus: 'withheld', geometryReviewReason: notice },
      });
    }
    for (const file of ['canonical-river-geometries/states/montana.json', 'explore-map-overview.json']) {
      const map = JSON.parse(readFileSync('public/data/' + file, 'utf8'));
      expect(map.features.some((f: { properties: { routeId: string } }) => slugs.has(f.properties.routeId))).toBe(false);
    }
  });

  it('keeps eight reviewed public-access planning reaches', () => {
    expect(montanaBitterrootRoutes).toHaveLength(8);
    for (const route of montanaBitterrootRoutes) {
      expect(route.scoreEligibility).toBe('planning');
      expect(route.gaugeSource?.siteId).toBe('12350250');
      expect(route.safetyProfile?.reviewStatus).toBe('reviewed');
      expect(route.logistics?.campingClassification).toBe('nearby_basecamp');
      expect(route.putIn?.name).toMatch(/Fishing Access|FAS/);
      expect(route.takeOut?.name).toMatch(/Fishing Access|FAS/);
      expect(route.evidenceNotes.find(note => note.label === 'Launch coordinate provenance')?.note).toContain('not necessarily surveyed water-entry toes');
      expect(route.sourceLinks.length).toBeGreaterThanOrEqual(7);
    }
  });
});
