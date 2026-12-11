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
    expect(first.reach).toBe("o'neill landing");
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
