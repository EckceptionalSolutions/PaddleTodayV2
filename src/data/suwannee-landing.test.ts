import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { suwanneeLeg } from '@paddletoday/api-contract';
import { listRivers } from '../lib/rivers';

const routes = listRivers().filter(r => r.slug.startsWith('suwannee-river-'));

it('joins the three published Peacock trips at the same river-left approach without routing cars to camp', () => {
  const peacock = routes.filter(r => r.slug.includes('peacock-slough'));
  expect(peacock).toHaveLength(3);
  const ends = peacock.map(route => {
    const upstream = suwanneeLeg(route.slug)?.start === 'peacock';
    const landing = upstream ? route.putIn : route.takeOut;
    expect(landing).toMatchObject({ latitude: 30.1025, longitude: -83.138, noVehicleAccess: true });
    const point = route.accessPoints!.at(upstream ? 0 : -1)!;
    expect(point).toMatchObject({ ...landing });
    expect(point.note).toContain('river left');
    const path = 'public/data/canonical-river-geometries/routes/' + route.slug + '.json';
    const geometry = JSON.parse(readFileSync(path, 'utf8')).geometry;
    const [lon, lat] = upstream ? geometry.coordinates[0][0] : geometry.coordinates.at(-1).at(-1);
    expect(Math.hypot((lon + 83.138) * 96300, (lat - 30.1025) * 111200)).toBeLessThan(60);
    return [lon, lat];
  });
  expect(ends[0]).toEqual(ends[1]);
  expect(ends[0]).toEqual(ends[2]);
});

it('only suggests Ellaville Bluff on through trips and keeps all four overnight restrictions', () => {
  const conflicts = routes.filter(r => suwanneeLeg(r.slug)?.overnightConflict);
  expect(conflicts).toHaveLength(4);
  for (const r of conflicts) {
    const overnight = r.logistics!.camping!;
    expect(overnight).toContain('closed');
    if (suwanneeLeg(r.slug)?.end === 'park') {
      expect(overnight).toContain('beyond this take-out');
      expect(r.sourceLinks.some(l => l.url.includes('twin-rivers-primitive-campsites'))).toBe(false);
    } else {
      expect(overnight).toContain('21.5 miles');
      expect(overnight).toContain('No camping during hunts');
      expect(r.sourceLinks.some(l => l.url.includes('twin-rivers-primitive-campsites'))).toBe(true);
    }
  }
});

it('keeps the park admission requirement separate from customer parking and flags disputed exits', () => {
  const full = routes.find(r => r.slug.endsWith('white-springs-outpost'))!;
  expect(full.logistics!.shuttle).toContain('included for the whole trip');
  expect(full.logistics!.permits).toContain('admission');
  const gibson = routes.filter(r => r.slug.includes('gibson'));
  expect(gibson).toHaveLength(7);
  expect(full.embedAccessNotice).toBeUndefined();
  for (const r of gibson) {
    expect(r.embedAccessNotice?.message).toBe(r.logistics!.accessCaveats![0]);
    expect(r.embedAccessNotice?.source.url).toBe('https://hamiltoncountyfl.com/parks-recreation/');
    expect(r.sourceLinks).toContainEqual(r.embedAccessNotice?.source);
    expect(r.statusText).toContain('Skip this route if unconfirmed');
    expect(r.accessPoints!.find(p => p.name.includes('Gibson'))!.note).toContain('county posts a closure');
    expect(r.accessPoints!.some(p => p.note?.includes('designated intermediate river-camp bailout'))).toBe(false);
  }
});
