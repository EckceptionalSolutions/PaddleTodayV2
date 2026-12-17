import { expect, it } from 'vitest';
import { projectAccessPreview } from './project-access-preview';

const start = { id: 'put-in', label: 'Start', latitude: 44, longitude: -93 };
const end = { id: 'take-out', label: 'End', latitude: 44, longitude: -92.9 };

it('shows the actual landings without connecting them when the outline is missing', () => {
  const preview = projectAccessPreview([{ ...start, spanCoordinates: [start, end] }, end]);
  expect(preview?.path).toBe('');
  expect(preview?.markers.map(m => m.id)).toEqual(['put-in', 'take-out']);
  expect(projectAccessPreview([start, end], [start])?.path).toBe('');
});

it('draws the selected segment north-up with accurate endpoint order', () => {
  const preview = projectAccessPreview([end, start], [start, { latitude: 44.05, longitude: -92.95 }, end])!;
  const [a, b] = preview.markers;
  expect(a.x).toBeLessThan(b.x);
  expect(a.y).toBeCloseTo(b.y);
  expect(preview.path).toContain('L150.00 26.00');
});

it('keeps the map action alone when a pin is missing or both markers overlap', () => {
  expect(projectAccessPreview([start])).toBeNull();
  expect(projectAccessPreview([{ ...start, id: 'route' }, end])).toBeNull();
  expect(projectAccessPreview([start, { ...start, id: 'take-out' }])).toBeNull();
});
