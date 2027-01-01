import { previousGpxPairs } from '@paddletoday/api-contract/gpx-downloads';
import { refreshLegacyGpx } from './legacy-gpx-cache';

export async function refreshCorrectedGpx(slug: string) {
  const pairs = previousGpxPairs(slug);
  const notice = document.querySelector('[data-landing-correction], [data-trace-correction]');
  if (notice?.hasAttribute('data-trace-correction')) {
    const segments = document.querySelector<HTMLElement>('[data-gpx-segments]')?.dataset.gpxSegments;
    if (segments) {
      for (const [putin, takeout] of JSON.parse(segments)) pairs.push({ putin, takeout });
    }
  }
  if (!pairs.length || !notice) return;
  const path = '/api/rivers/' + slug + '/trip.gpx';
  await refreshLegacyGpx([path, ...pairs.map(pair => path + '?' + new URLSearchParams(pair))], notice, 'corrected');
}
