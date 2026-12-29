import { describe, expect, it } from 'vitest';
import { createRouteSearch, createTripSearch, normalizeSearchText, routeSearchText } from './search-text';

describe('route search text', () => {
  it.each([
    [' Cañon   City ', 'canon city'],
    ['Coeur d’Alene', "coeur d'alene"],
    ['CAN\u0303ON\tCITY', 'canon city'],
    ['  \n  ', ''],
  ])('normalizes %s for matching', (input, expected) => {
    expect(normalizeSearchText(input)).toBe(expected);
  });
});

describe('route search across fields', () => {
  it('matches a river and a place or landing in different fields', () => {
    const text = routeSearchText('Green River Dennison Ferry to Green River Ferry Mammoth Cave');
    expect(createRouteSearch('green RIVER, mammoth cave').matches(text, 'Kentucky')).toBe(true);
    expect(createRouteSearch('Green River missing').matches(text, 'Kentucky')).toBe(false);
    expect(createRouteSearch('Green River').matches('fox river green street')).toBe(false);
  });
  it('checks postal codes and multiword states against the actual state', () => {
    expect(createRouteSearch('Green River KY').matches('green river rocky', 'Utah')).toBe(false);
    expect(createRouteSearch('New River West Virginia').matches('new river', 'West Virginia')).toBe(true);
    expect(createRouteSearch('West Virginia').matches('west landing', 'Virginia')).toBe(false);
    expect(createRouteSearch('New River WV').matches('new river', ['Virginia', 'West Virginia'])).toBe(true);
    expect(createRouteSearch('Colorado River AZ').matches('colorado river', 'Arizona')).toBe(true);
  });
  it('uses the catalog state when searching a saved trip by river and postal code', () => {
    const route = { name: 'Green River', slug: 'green', putInName: 'First', takeOutName: 'Last', putInId: '', takeOutId: '' };
    const matches = createTripSearch('Green River, KY', [{ slug: 'green', state: 'Kentucky', region: 'Mammoth Cave' }]);
    expect(matches(route)).toBe(true);
    expect(matches({ ...route, slug: 'different' })).toBe(false);
  });
});
