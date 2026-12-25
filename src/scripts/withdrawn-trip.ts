import { westForkSlug, westForkGpxPaths } from '../data/routes/bruneau-holds.js';
import { riverbank, southHoricon, schroonHolds, schroonGpxPaths } from '../data/routes/schroon-holds.js';
import { refreshLegacyGpx } from './legacy-gpx-cache';

export function showWithdrawnTrip() {
  const path = location.pathname.replace(/\/$/, '');
  const slug = [westForkSlug, southHoricon, riverbank].find(id => path === '/rivers/' + id);
  if (!slug) return;
  const title = document.querySelector('#not-found-title');
  const message = document.querySelector('[data-missing-description]');
  if (!title || !message) return;
  const bruneau = slug === westForkSlug;
  const heading = bruneau ? 'West Fork Bruneau trip withdrawn' : 'Schroon River trip withdrawn';
  document.title = heading + ' | Paddle Today';
  title.textContent = heading;
  message.textContent = bruneau
    ? 'The take-out marker for Rowland to Indian Hot Springs was in the wrong place. '
      + 'Do not use previously downloaded GPX files or saved directions for this trip.'
    : schroonHolds[slug as keyof typeof schroonHolds];
  void refreshLegacyGpx(bruneau ? westForkGpxPaths : schroonGpxPaths(slug), message, 'withdrawn');
}
