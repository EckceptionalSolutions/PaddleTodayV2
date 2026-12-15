import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { listRiverGroups } from '../lib/rivers';
import { featuredGroup, guides, guideText } from './content';

const groups = new Map(listRiverGroups().map(group => [group.riverId, group]));

describe('river guide configuration', () => {
  it('matches copy and panel filenames to catalog rivers', () => {
    const ids = new Set(Object.keys(guides));
    for (const folder of ['trips', 'context']) {
      for (const file of readdirSync(new URL('./' + folder + '/', import.meta.url))) {
        if (file.endsWith('.astro')) ids.add(file.slice(0, -6));
      }
    }
    expect([...ids].filter(id => !groups.has(id))).toEqual([]);
  });

  it('keeps default groups intact and resolves optional count-aware copy', () => {
    const group = groups.get('lamoille-river-vermont')!;
    expect(featuredGroup(group, {})).toBe(group);
    expect(guideText(undefined, 5)).toBeUndefined();
    expect(guideText('Trip guide', 5)).toBe('Trip guide');
    expect(guideText(count => count + ' routes', 5)).toBe('5 routes');
  });

  it.each([
    ['black-creek-mississippi', 6],
    ['lamoille-river-vermont', 5],
  ] as const)('keeps the featured %s picker in catalog order', (id, count) => {
    const group = groups.get(id)!;
    const guide = guides[id]!;
    const slugs = guide.featuredTrips!.map(trip => trip.slug);
    const original = group.routes.slice();
    const selected = featuredGroup(group, guide);
    expect(selected.routeCount).toBe(count);
    expect(selected.routes).toHaveLength(count);
    expect(selected.routes).toEqual(original.filter(route => slugs.includes(route.slug)));
    expect(group.routes).toEqual(original);
  });

  it('rejects missing, duplicate or empty featured selections', () => {
    const group = groups.get('black-creek-mississippi')!;
    const trip = guides[group.riverId]!.featuredTrips![0];
    for (const featuredTrips of [[], [trip, trip], [{ ...trip, slug: 'missing' }]]) {
      expect(() => featuredGroup(group, { featuredTrips })).toThrow(group.riverId);
    }
  });
});
