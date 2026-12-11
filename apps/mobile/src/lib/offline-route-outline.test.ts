import { describe, expect, it } from 'vitest';
import { projectOfflineOutline } from './offline-route-outline';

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
