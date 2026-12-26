import { previousGpxPairs } from '@paddletoday/api-contract';
import { refreshLegacyGpx } from './legacy-gpx-cache';

export async function refreshCorrectedGpx(slug: string) {
  const pairs = previousGpxPairs(slug);
  const notice = document.querySelector('[data-landing-correction]');
  if (!pairs.length || !notice) return;
  const path = '/api/rivers/' + slug + '/trip.gpx';
  await refreshLegacyGpx([path, ...pairs.map(pair => path + '?' + new URLSearchParams(pair))], notice, 'corrected');
}
