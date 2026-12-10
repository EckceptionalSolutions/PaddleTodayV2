import { describe, expect, it } from 'vitest';
import { type MobileSearchEntry } from '@paddletoday/api-contract';
import { homeSearchSlugs, prepareHomeSearch, tripSearchSlugs } from './home-search';

const row: MobileSearchEntry = {
  slug: 'north', group: 'red', name: 'Red River', reach: 'Upper reach', region: 'North',
  state: 'Minnesota', access: 'Mill Landing', terms: 'easy Mill Landing Old Ferry Québec launch', score: 50,
};

describe('Home route search', () => {
  const index = prepareHomeSearch([row, { ...row, slug: 'south', score: 60 },
    { ...row, slug: 'other', group: 'other', name: 'Mill Landing' }]);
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
