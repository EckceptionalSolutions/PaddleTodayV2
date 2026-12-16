import { expect, it, vi } from 'vitest';
import { originalGalleryUri, routePhotoForRiver, sizedPhotoUri } from './route-photos';

vi.mock('./api-base-url', () => ({ resolveApiUrl: (path: string) => new URL(path, 'https://example.test').href }));

it('selects the same photograph for each display size', () => {
  const river = { slug: 'des-moines-river-bentonsport-bonaparte' };
  const original = new URL(routePhotoForRiver(river).uri);
  for (const size of ['hero', 'card'] as const) {
    const photo = routePhotoForRiver(river, size);
    expect(photo.sourceKind).toBe('route');
    const url = new URL(photo.uri);
    expect(url.pathname).toBe('/gallery/variants/' + size + '/' + original.pathname.slice('/gallery/'.length) + '.webp');
    expect(url.search).toBe('');
    expect(originalGalleryUri(url.href)).toBe(original.href);
  }
});

it('preserves queries, external paths and fallbacks while supporting WebP originals', () => {
  for (const path of ['/gallery/photo.jpg?v=9', '/gallery/photo.jpg#top', '/gallery/fallbacks/river-fallback-marsh.jpg',
    '/gallery/variants/card/photo.jpg.webp', 'https://other.test/gallery/variants/card/photo.jpg.webp']) {
    expect(sizedPhotoUri(path, 'card')).toBe(new URL(path, 'https://example.test').href);
  }
  expect(originalGalleryUri('https://other.test/gallery/variants/card/photo.jpg.webp'))
    .toBe('https://other.test/gallery/variants/card/photo.jpg.webp');
  expect(originalGalleryUri(sizedPhotoUri('/gallery/group/a.webp', 'card'))).toBe('https://example.test/gallery/group/a.webp');
});

it('uses available placeholder variants and preserves unknown external sources', () => {
  expect(sizedPhotoUri('/gallery/fallbacks/river-fallback-stream.jpg', 'hero')).toMatch(/stream-hero\.webp$/);
  expect(sizedPhotoUri('/gallery/fallbacks/river-fallback-marsh.jpg', 'card')).toContain('marsh.jpg');
  expect(sizedPhotoUri('https://example.test/image.jpg?width=1600', 'card')).toBe('https://example.test/image.jpg?width=1600');
  expect(sizedPhotoUri('https://www.nps.gov/image.jpg?a=1&width=1600', 'card')).toBe('https://www.nps.gov/image.jpg?a=1&width=640');
});
