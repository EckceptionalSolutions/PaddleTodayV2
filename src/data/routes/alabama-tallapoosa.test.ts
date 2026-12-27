import { describe, expect, it } from 'vitest';
import { alabamaTallapoosaRoutes } from './alabama-tallapoosa';
import { routeInventory } from '../rivers';
import { auditRouteSafety } from '../../lib/route-safety-audit';

describe('Alabama Tallapoosa starter routes', () => {
  it('publishes the three Harold Banks sections as scored, direct-gauge routes', () => {
    expect(alabamaTallapoosaRoutes).toHaveLength(7);
    expect(new Set(alabamaTallapoosaRoutes.map(route => route.id)).size).toBe(7);
    expect(alabamaTallapoosaRoutes.every(route => route.scoreEligibility === 'scored')).toBe(true);
    expect(alabamaTallapoosaRoutes.every(route => route.gaugeSource.kind === 'direct')).toBe(true);
    expect(alabamaTallapoosaRoutes.every(route => route.logistics?.campingClassification === 'on_route_campsite')).toBe(true);
    expect(alabamaTallapoosaRoutes.every(route => route.putIn && route.takeOut && route.putIn.latitude !== route.takeOut.latitude)).toBe(true);
  });

  it('distinguishes the two sides of the river and keeps the island launch downstream of AL 49', () => {
    const [upper, middle, lower, island] = alabamaTallapoosaRoutes;
    expect(upper.putIn).toMatchObject({ latitude: 33.0235718, longitude: -85.575821 });
    expect(upper.takeOut).toEqual(middle.putIn);
    expect(middle.putIn).toMatchObject({ latitude: 32.9656128, longitude: -85.647892 });
    expect(middle.takeOut).toEqual(lower.putIn);
    expect(lower.putIn).toMatchObject({ latitude: 32.9761721, longitude: -85.7410287 });
    expect(island.putIn).toMatchObject({ latitude: 32.9886738, longitude: -85.757785 });
    expect(island.accessPoints?.[0].note).toContain('four-wheel drive');
    expect(island.takeOut).toEqual(lower.takeOut);
    expect(lower.takeOut).toMatchObject({ latitude: 32.95654, longitude: -85.8102889 });
  });

  it('is registered and carries the required safety evidence', () => {
    for (const route of alabamaTallapoosaRoutes) {
      expect(routeInventory.some(candidate => candidate.id === route.id)).toBe(true);
      expect(auditRouteSafety([route])).toEqual([]);
      expect(route.accessPoints?.every(point => point.note && point.note.length > 20)).toBe(true);
      expect(route.evidenceNotes.some(note => note.label === 'Flow scoring cues')).toBe(true);
      expect(route.safetyProfile?.hazards).toContain('private_banks');
    }
  });
});
