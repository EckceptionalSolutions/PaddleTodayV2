import { previousGpxPair } from '@paddletoday/api-contract';
import { refreshLegacyGpx } from './legacy-gpx-cache';

export async function refreshCorrectedGpx(slug: string) {
  const pair = previousGpxPair(slug);
  const notice = document.querySelector('[data-landing-correction]');
  if (!pair || !notice) return;
  const path = '/api/rivers/' + slug + '/trip.gpx';
  await refreshLegacyGpx([path, path + '?' + new URLSearchParams(pair)], notice, 'corrected');
}
