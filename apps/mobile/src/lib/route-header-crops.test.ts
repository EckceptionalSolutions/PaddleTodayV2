import { expect, it } from 'vitest';
import { routeHeaderCrop } from './route-header-crops';

it('positions the same part of a river in tall and short headers', () => {
  for (const height of [96, 52]) {
    const overflow = 390 * 2000 / 1500 - height;
    const crop = routeHeaderCrop('https://example.org/river/rice-creek-2.jpg?v=2', 390, height);
    expect(crop?.top).toBeCloseTo(-overflow * 0.66);
    expect(crop?.bottom).toBeCloseTo(-overflow * 0.34);
    expect(routeHeaderCrop('pike-river-usgs-sampling.webp', 390, height)?.top).toBeCloseTo(0);
    expect(routeHeaderCrop('cannon-northfield.jpg', 390, height)?.top).toBeCloseTo(-(390 * 1800 / 1334 - height) * 0.28);
  }
});

it('separates photo-free headers from centered defaults', () => {
  expect(routeHeaderCrop('/photos/pine-river-float.webp', 390, 96)).toBeNull();
  expect(routeHeaderCrop('/photos/new-river.webp', 390, 96)).toBeUndefined();
});
