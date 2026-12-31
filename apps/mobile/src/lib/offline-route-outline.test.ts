import { describe, expect, it } from 'vitest';
import { projectOfflineOutline, projectTrackOutline } from './offline-route-outline';

describe('offline route outline', () => {
  it('preserves separated lines and both landing positions after downsampling', () => {
    const first = Array.from({ length: 702 }, (_, index) => [index / 1000, 0]);
    const second = [[1, 1], [2, 2]];
    const { path, markers } = projectOfflineOutline([first, second],
      { id: 'a', longitude: 0, latitude: 0 }, { id: 'b', longitude: 2, latitude: 2 }, 300, 280);
    const [start, end] = markers;
    expect(path.split('M')).toHaveLength(3);
    expect(path.startsWith(`M${start.x.toFixed(2)} ${start.y.toFixed(2)}`)).toBe(true);
    expect(path.endsWith(`L${end.x.toFixed(2)} ${end.y.toFixed(2)}`)).toBe(true);
    expect(path.match(/L/g)).toHaveLength(352);
    expect(end.y).toBeLessThan(start.y);
  });
});

describe('recorded paddle track previews', () => {
  it('only rounds corners in thumbnails, keeping gaps and endpoints intact', () => {
    const segment = [{ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 }, { latitude: 1, longitude: 1 }];
    const segments = [segment, [...segment].reverse()];
    const full = projectTrackOutline(segments, 160, 160)!;
    const thumb = projectTrackOutline(segments, 160, 160, true)!;
    expect(full.path).not.toContain('Q');
    expect(thumb.markers).toEqual(full.markers);
    expect(thumb.path.match(/Q/g)).toHaveLength(2);
    expect(thumb.path.match(/M/g)).toHaveLength(2);
    expect(thumb.path.split(' ').at(-1)).toEqual(full.path.split(' ').at(-1));
  });

  it('skips empty recordings and centers a stationary track', () => {
    expect(projectTrackOutline([[], []], 300, 108)).toBeNull();
    const outline = projectTrackOutline([[{ latitude: 45, longitude: -93 }]], 300, 108)!;
    expect(outline.path).toBe('M150.00 54.00');
    expect(outline.markers).toEqual([
      { id: 'start', x: 150, y: 54 }, { id: 'finish', x: 150, y: 54 },
    ]);
  });

  it('keeps pause gaps and endpoints while bounding a 6,000-point preview', () => {
    const points = Array.from({ length: 6000 }, (_, i) => ({ latitude: 45 + i / 100000, longitude: -93 + i / 100000 }));
    const segments = [[], points.slice(0, 3000), [], points.slice(3000), []];
    const { path, markers: [start, finish] } = projectTrackOutline(segments, 300, 108)!;
    expect(path.match(/M/g)).toHaveLength(2);
    expect(path.match(/L/g)!.length).toBeLessThan(700);
    expect(path.startsWith(`M${start.x.toFixed(2)} ${start.y.toFixed(2)}`)).toBe(true);
    expect(path.endsWith(`L${finish.x.toFixed(2)} ${finish.y.toFixed(2)}`)).toBe(true);
    expect(finish.y).toBeLessThan(start.y);
    expect(finish.x).toBeGreaterThan(start.x);
    expect(points).toHaveLength(6000);
  });
});
