import { describe, expect, it } from 'vitest';
import { type MobileSearchEntry } from '@paddletoday/api-contract';
import { prepareHomeSearch, rankRouteSearch } from './home-search';

const homeSearchSlugs = (index: ReturnType<typeof prepareHomeSearch>, q: string) => rankRouteSearch(index, q, 'home').map(row => row.slug);
const tripSearchSlugs = (index: ReturnType<typeof prepareHomeSearch>, q: string) => rankRouteSearch(index, q, 'trips').map(row => row.slug);

const row: MobileSearchEntry = {
  slug: 'north', group: 'red', name: 'Red River', reach: 'Upper reach', region: 'North',
  state: 'Minnesota', access: 'Mill Landing', terms: 'easy Mill Landing Old Ferry Québec launch', score: 50,
};

describe('Home route search', () => {
  const index = prepareHomeSearch([row, { ...row, slug: 'south', score: 60 },
    { ...row, slug: 'other', group: 'other', name: 'Mill Landing' }]);
  it('preserves normalized fields with accents, smart quotes, repeated spaces and tabs', () => {
    const [first] = prepareHomeSearch([{ ...row, name: '  La  Rivière  ', reach: 'O’Neill\tLanding', region: 'Midwest' }]);
    expect(first.name).toBe('la riviere');
    expect(first.reach).toBe('o neill landing');
    expect(first.region).toBe('midwest');
  });
  it('shares normalized entries on reopen and replaces them when the index is refreshed', () => {
    const entries = [row];
    const prepared = prepareHomeSearch(entries);
    expect(prepareHomeSearch(entries)).toBe(prepared);
    const refreshed = prepareHomeSearch([{ ...row, name: 'New Fork' }]);
    expect(tripSearchSlugs(refreshed, 'new fork')).toEqual(['north']);
    expect(tripSearchSlugs(prepared, 'new fork')).toEqual([]);
  });
  it('ranks exact names, then picks the best matching reach per river', () => {
    expect(homeSearchSlugs(index, 'Mill Landing')).toEqual(['other', 'south']);
  });
  it('opens a full reach label even if another trip scores higher and shares both names', () => {
    const reach = 'Mill Landing / Old Ferry to O’Neill';
    const prepared = prepareHomeSearch([
      { ...row, slug: 'reverse', reach: 'O’Neill to Mill Landing / Old Ferry', score: 90 },
      { ...row, reach, score: 10 },
    ]);
    const query = "Mill Landing / Old Ferry to O'Neill";
    expect(rankRouteSearch(prepared, query, 'home')[0]).toMatchObject({ slug: 'north', onlyMatch: true });
    expect(tripSearchSlugs(prepared, query)).toEqual(['north', 'reverse']);
    expect(rankRouteSearch(prepared, 'Mill Landing', 'home')[0].onlyMatch).toBe(false);
    expect(rankRouteSearch(index, 'Upper reach', 'home')[0].onlyMatch).toBe(false);
  });
  it('keeps a destination state in an exact label without weakening separate state filters', () => {
    const reach = 'West End Beach to Milford Beach, Pennsylvania';
    const prepared = prepareHomeSearch([{ ...row, reach, state: 'New York' }]);
    expect(homeSearchSlugs(prepared, reach)).toEqual(['north']);
    expect(homeSearchSlugs(prepared, 'Milford Beach PA')).toEqual(['north']);
    expect(tripSearchSlugs(prepared, 'Milford Beach, Pennsylvania')).toEqual(['north']);
    expect(homeSearchSlugs(prepared, 'West End Beach PA')).toEqual([]);
    expect(homeSearchSlugs(prepared, 'Milford Beach NJ')).toEqual([]);
    expect(homeSearchSlugs(prepared, 'PA')).toEqual([]);
    expect(homeSearchSlugs(prepared, 'Milford Beach NY')).toEqual(['north']);
  });
  it('distinguishes a single reach on each river before grouping and truncating', () => {
    const entries = [row, ...Array.from({ length: 10 }, (_, i) => ({
      ...row, slug: 'other-' + i, group: 'other-' + i, score: 40,
    })), { ...row, slug: 'south', reach: 'South fork', score: 1 }];
    const prepared = prepareHomeSearch(entries);
    const broad = rankRouteSearch(prepared, 'Red River', 'home');
    expect(broad).toHaveLength(10);
    expect(broad[0]).toMatchObject({ slug: 'north', onlyMatch: false });
    expect(broad[1].onlyMatch).toBe(true);
    expect(rankRouteSearch(prepared, 'south fork', 'home')[0]).toMatchObject({ slug: 'south', onlyMatch: true });
    expect(rankRouteSearch(prepared, 'Red River', 'home')[0].onlyMatch).toBe(false);
  });
  it('keeps separate reaches for trip selection, ordered by name and reach, and limits card requests', () => {
    const reaches = Array.from({ length: 12 }, (_, i) => ({
      ...row, slug: String(i), reach: String(i).padStart(2, '0'), score: i,
    })).reverse();
    expect(tripSearchSlugs(prepareHomeSearch(reaches), 'red river')).toEqual(
      Array.from({ length: 10 }, (_, i) => String(i)),
    );
    expect(tripSearchSlugs(index, 'Quebec launch')).toContain('north');
  });
  it('finds state abbreviations, aliases and intermediate accesses without a conditions download', () => {
    for (const text of ['MN', 'Old Ferry', 'Quebec launch']) {
      expect(homeSearchSlugs(index, text)).toContain('south');
    }
    expect(homeSearchSlugs(index, '  ')).toEqual([]);
    expect(homeSearchSlugs(index, 'missing')).toEqual([]);
  });
});
