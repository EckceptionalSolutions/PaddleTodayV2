import { describe, expect, it } from 'vitest';
import { listRivers, listScoredRivers } from './rivers';
import { routeCoverageRow } from './route-coverage';
import { getApprovedRoutePhotos } from '../data/route-gallery';

describe('route dashboard', () => {
  const routes = listRivers();
  const rows = routes.map(routeCoverageRow);
  it('matches public scoring eligibility and only counts assigned gallery photos', () => {
    expect(new Set(rows.map(r => r.slug)).size).toBe(rows.length);
    expect(rows.filter(r => r.scoring).map(r => r.slug)).toEqual(listScoredRivers().map(r => r.slug));
    expect(rows.filter(r => r.photo === 'route').map(r => r.slug))
      .toEqual(routes.filter(r => getApprovedRoutePhotos(r.slug).length).map(r => r.slug));
  });

  it('keeps zero and negative bounds and ignores ideal values and non-finite bounds', () => {
    const route = listScoredRivers()[0];
    const profile = { ...route.profile, tooLow: -2, tooHigh: 0, idealMax: 8 };
    expect(routeCoverageRow({ ...route, profile }).scoring).toMatchObject({ lower: -2, upper: 0 });
    expect(routeCoverageRow({ ...route, profile: { ...profile, tooLow: undefined, tooHigh: NaN } }).scoring)
      .toMatchObject({ lower: null, upper: null });
    expect(routeCoverageRow({ ...route, profile, scoreEligibility: 'planning' }).scoring).toBeNull();
  });

  it('requires exact trip service and distinguishes unreviewed rivers', () => {
    const match = routes.find(route => routeCoverageRow(route).outfitter === 'Matched')!;
    expect(routeCoverageRow({ ...match, slug: 'unserved' }).outfitter).toBe('No match');
    expect(routeCoverageRow({ ...match, riverId: 'new-river-for-test' }).outfitter).toBe('Unreviewed');
  });
});
