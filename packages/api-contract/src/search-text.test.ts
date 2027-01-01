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
  it.each([
    ['Sailor Bar / Illinois', 'California'],
    ['Horseshoe on the Colorado', 'Texas'],
    ['End-of-road / Middle Fork hike-in', 'Idaho'],
  ])('recognizes a complete published access name ending in a state word or code: %s', (name, state) => {
    const reach = name + ' to Lake Park';
    expect(createRouteSearch(name).matches(routeSearchText(reach), state, reach)).toBe(true);
    expect(createRouteSearch('Lake Park PA').matches(routeSearchText(reach), state, reach)).toBe(false);
  });
  it('matches a state on the named end of a trip without inferring it from free text', () => {
    const reach = 'Lobatos Bridge, Colorado to Lee Trail, New Mexico';
    const text = routeSearchText(reach);
    expect(createRouteSearch('Lobatos Bridge CO').matches(text, 'New Mexico', reach)).toBe(true);
    for (const query of ['CO', 'Bridge CO', 'Lee Trail CO', 'Lobatos Bridge AZ']) {
      expect(createRouteSearch(query).matches(text, 'New Mexico', reach)).toBe(false);
    }
    expect(createRouteSearch('Lobatos Bridge CO').matches(text, 'New Mexico')).toBe(false);
  });
  it.each(['put-in', 'carry in'])('treats %s as an access term and still honors state filters', wording => {
    const text = routeSearchText('Gorge ' + wording);
    const query = createRouteSearch('Gorge ' + wording);
    expect(query.matches(text, 'Colorado')).toBe(true);
    expect(query.matches('gorge putney carry landing', 'Indiana')).toBe(false);
    expect(createRouteSearch('Gorge ' + wording + ' CO').matches(text, 'Colorado')).toBe(true);
    expect(createRouteSearch('Gorge ' + wording + ' IN').matches(text, 'Colorado')).toBe(false);
    expect(createRouteSearch('Gorge IN').matches(text, 'Colorado')).toBe(false);
    expect(createRouteSearch('Gorge in Indiana').matches(text, 'Indiana')).toBe(true);
  });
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
