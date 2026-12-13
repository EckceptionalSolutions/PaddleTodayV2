import { westForkSlug, westForkGpxPaths } from '../data/routes/bruneau-holds.js';

import { refreshLegacyGpx } from './legacy-gpx-cache';

export function showWithdrawnTrip() {
  const path = '/rivers/' + westForkSlug;
  if (location.pathname !== path && location.pathname !== path + '/') return;
  const title = document.querySelector('#not-found-title');
  const message = document.querySelector('[data-missing-description]');
  if (!title || !message) return;
  document.title = 'West Fork Bruneau trip withdrawn | Paddle Today';
  title.textContent = 'West Fork Bruneau trip withdrawn';
  message.textContent = 'The take-out marker for Rowland to Indian Hot Springs was in the wrong place. '
    + 'Do not use previously downloaded GPX files or saved directions for this trip.';
  void refreshLegacyGpx(westForkGpxPaths, message, 'withdrawn');
}
