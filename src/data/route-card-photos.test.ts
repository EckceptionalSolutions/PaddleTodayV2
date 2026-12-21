import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { rivers } from './rivers';
import { cardPhotos, getCardPhoto } from './route-card-photos';

it('keeps the reviewed trip photos local, credited and unique per card', () => {
  const slugs = new Set(rivers.map(r => r.slug));
  const trips = cardPhotos.flatMap(photo => photo.trips);
  expect(trips).toHaveLength(36);
  expect(new Set(trips).size).toBe(trips.length);
  expect(cardPhotos).toHaveLength(21);
  expect(cardPhotos.map(photo => photo.file).sort()).toEqual(readdirSync('public/gallery/route-cards').sort());
  for (const photo of cardPhotos) {
    expect(photo.trips.length).toBeGreaterThan(0);
    expect(photo.caption && photo.credit && photo.license).toBeTruthy();
    expect(new URL(photo.source).protocol).toBe('https:');
    expect(new URL(photo.terms).protocol).toBe('https:');
    for (const slug of photo.trips) {
      expect(slugs.has(slug)).toBe(true);
      expect(getCardPhoto(slug)?.src.endsWith('/gallery/route-cards/' + photo.file)).toBe(true);
    }
  }
});

it('keeps area images scoped to the reviewed reaches', () => {
  expect(getCardPhoto('rio-grande-mariscal-canyon-talley-solis')?.file).toBe('mariscal-tight-squeeze.webp');
  expect(getCardPhoto('colorado-river-utley-bridge-fishermans-park')?.file).toBe('bastrop-bridge.webp');
  expect(getCardPhoto('guadalupe-river-fm3351-state-park')?.file).toBe('guadalupe-state-park-bluff.webp');
  expect(getCardPhoto('suwannee-river-white-springs-outpost')?.file).toBe('white-springs-oaks.webp');
  for (const slug of ['suwannee-river-peacock-slough-adams-tract', 'ichetucknee-river-north-launch-south-takeout',
    'elm-fork-trinity-river-hebron-parkway-mcinnish-park', 'colorado-river-fishermans-park-lost-pines']) {
    expect(getCardPhoto(slug)).toBeUndefined();
  }
});
