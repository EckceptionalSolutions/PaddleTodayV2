import type { River } from './types';

import { distanceReview } from '../data/route-distance-review';
export { distanceReview };

export function qualifyRouteEstimate(river: River & { riverId: string }) {
  if (!distanceReview.has(river.slug) || !river.logistics) return river;
  const warning = 'The listed mileage conflicts with the mapped endpoints. Verify the route and allow time for the shuttle before planning a trip.';
  const cleaned = river.summary.replace(/^(?:A distinct approximately |A )?(?:six|\d+(?:\.\d+)?)-mile /, '');
  const summary = cleaned.charAt(0).toUpperCase() + cleaned.slice(1) + ' ' + warning;
  return {
    ...river,
    summary,
    logistics: {
      ...river.logistics, summary,
      distanceLabel: 'Distance under review',
      estimatedPaddleTime: 'Time unknown until mileage is verified',
    },
    // Two endpoints only. An unmeasured pair follows the existing convention
    // of equal mile markers. Preserve names, order, IDs, coordinates and notes.
    accessPoints: river.accessPoints?.map(point => ({ ...point, mileFromStart: 0 })),
    evidenceNotes: river.evidenceNotes.map(note =>
      ['Route and distance', 'Named New York corridor', 'Official route corridor', 'Named route and endpoints'].includes(note.label)
        ? { ...note, value: 'Mileage under review', note: warning }
        : note),
  };
}
