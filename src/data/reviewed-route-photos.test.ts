import { mirabelHolds } from './routes/mirabel-holds.js';
import { tailwaterEast } from './routes/iowa-dam-holds.js';
import { oatka } from './routes/oatka-hold.js';
import { wilmington } from './routes/new-york-track-holds.js';
import { existsSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { hadley } from './routes/hadley-hold.js';
import { middleville } from './routes/middleville-hold.js';
import { listAllRiversForAudit, listRivers, WITHHELD_ROUTE_SLUGS } from '../lib/rivers';
import { getApprovedRoutePhotos, getRouteGalleryPhotos, getRoutePreviewPhoto } from './route-gallery';
import photos from './reviewed-route-photos.json';

it('keeps local photos credited and assigns each reviewed trip once', () => {
  const routes = new Map(listRivers().map(route => [route.slug, route]));
  // Keep the reviewed photos and attribution on the withdrawn study records.
  const studies = new Set([hadley, middleville, wilmington, oatka, tailwaterEast, ...Object.keys(mirabelHolds)]);
  const inventory = new Map(listAllRiversForAudit().map(route => [route.slug, route]));
  for (const slug of studies) {
    expect(routes.has(slug)).toBe(false);
    expect(WITHHELD_ROUTE_SLUGS.has(slug)).toBe(true);
  }
  const assigned = new Set<string>();
  const files = new Set<string>();
  const ids = new Set<string>();
  for (const photo of photos) {
    expect(photo.routes.length + photo.riverFallbacks.length).toBeGreaterThan(0);
    expect(photo.src).toMatch(/^\/gallery\/[\w./-]+$/);
    expect(existsSync('public' + photo.src), photo.src).toBe(true);
    expect(files.has(photo.src)).toBe(false);
    files.add(photo.src);
    expect(photo.credit && photo.caption && photo.licenseLabel).toBeTruthy();
    for (const url of [photo.sourceUrl, photo.licenseUrl]) expect(new URL(url).protocol).toBe('https:');
    const photoIds = new Set<string>();
    for (const slug of [...photo.routes, ...photo.riverFallbacks]) {
      expect(assigned.has(slug), slug).toBe(false);
      assigned.add(slug);
      const route = (studies.has(slug) ? inventory : routes).get(slug)!;
      expect(route, slug).toBeDefined();
      const exact = photo.routes.includes(slug);
      const preview = getRoutePreviewPhoto(route);
      expect(preview, slug).toMatchObject({
        sourceKind: exact ? 'route' : 'river',
        isPlaceholder: false,
        credit: photo.credit,
        takenLabel: photo.licenseLabel,
        attribution: { sourceUrl: photo.sourceUrl, licenseUrl: photo.licenseUrl },
      });
      expect(preview.src.endsWith(photo.src)).toBe(true);
      expect(getApprovedRoutePhotos(slug)).toHaveLength(exact ? 1 : 0);
      const [lead] = getRouteGalleryPhotos(route);
      expect(lead.src).toBe(preview.src);
      if (!exact) expect(lead.caption).toContain('not necessarily this exact reach');
      photoIds.add(preview.id);
    }
    expect(photoIds.size).toBe(1);
    ids.add([...photoIds][0]);
  }
  expect(ids.size).toBe(photos.length);
  expect(readdirSync('public/gallery/reviewed').map(file => '/gallery/reviewed/' + file).sort())
    .toEqual([...files].filter(src => src.startsWith('/gallery/reviewed/')).sort());
});

it('distinguishes the Bastrop bridge from the previous trip ending just upstream', () => {
  const downstream = getRoutePreviewPhoto({ slug: 'colorado-river-fishermans-park-lost-pines' });
  const upstream = getRoutePreviewPhoto({ slug: 'colorado-river-utley-bridge-fishermans-park' });
  expect(downstream.sourceKind).toBe('route');
  expect(upstream.sourceKind).toBe('river');
  expect(upstream.src).toBe(downstream.src);
});
