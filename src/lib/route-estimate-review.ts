import type { River } from './types';

// Reviewed exceptions from the December 12 route audit. Retain raw source
// data for rechecks. Remove a hold only after verifying the exact access pair.
export const distanceReview = new Set([
  'russian-river-cloverdale-del-rio',
  'merrimack-river-intervale-bow',
  'merrimack-river-intervale-lambert-park',
  'merrimack-river-sewalls-lambert-park',
  'grass-river-pyrites-canton',
  'salmon-river-rough-creek-yankee-fork',
  'west-fork-bruneau-rowland-indian-hot-springs',
  'kennebec-river-gardiner-bath',
  'penobscot-river-t3r11-medway',
  'penobscot-river-winn-lincoln',
  'penobscot-river-eddington-orrington',
  'androscoggin-river-hanover-mexico',
  'androscoggin-river-turner-durham',
  'saint-croix-river-calais-robbinston',
  'st-john-river-fort-kent-van-buren',
]);

export function qualifyRouteEstimate(river: River & { riverId: string }) {
  if (!distanceReview.has(river.slug) || !river.logistics) return river;
  const warning = 'The listed mileage conflicts with the mapped endpoints. Verify the route and allow time for the shuttle before planning a trip.';
  const cleaned = river.summary
    .replace(/^(?:A distinct approximately |A )?(?:six|\d+(?:\.\d+)?)-mile /, '')
    .replace(/^About 11 river miles from Winn .*?day trip\. /, 'Winn to Lincoln. ');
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
