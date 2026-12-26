import { existsSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { middleville } from './routes/middleville-hold.js';
import { listAllRiversForAudit, listRivers, WITHHELD_ROUTE_SLUGS } from '../lib/rivers';
import { getApprovedRoutePhotos, getRouteGalleryPhotos, getRoutePreviewPhoto } from './route-gallery';
import photos from './reviewed-route-photos.json';

it('keeps local photos credited and assigns each reviewed trip once', () => {
  const routes = new Map(listRivers().map(route => [route.slug, route]));
  // Preserve the reviewed photo and attribution on the private study record.
  // The other mainstem reach already has its own route-specific USGS photo.
  expect(routes.has(middleville)).toBe(false);
  expect(WITHHELD_ROUTE_SLUGS.has(middleville)).toBe(true);
  const study = listAllRiversForAudit().find(r => r.slug === middleville)!;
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
      const route = slug === middleville ? study : routes.get(slug)!;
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
