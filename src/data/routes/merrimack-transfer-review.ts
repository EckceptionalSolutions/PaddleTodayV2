import { merrimackGeometryHolds } from './merrimack-geometry-holds.js';
import type { River } from '../../lib/types';
import { garvinsFallsHolds } from './garvins-falls-holds.js';

const accessHolds: Readonly<Record<string, string>> = garvinsFallsHolds;
const outlineHolds: Readonly<Record<string, string>> = merrimackGeometryHolds;

export function reviewMerrimackTransfer(route: River): River {
  const reason = accessHolds[route.slug] ?? outlineHolds[route.slug];
  if (!reason) return route;
  const profile = route.safetyProfile;
  if (!profile) throw new Error('Missing Merrimack safety profile for ' + route.slug);
  return {
    ...route,
    safetyProfile: {
      ...profile,
      reviewStatus: accessHolds[route.slug] ? 'needs_review' : profile.reviewStatus,
      hazards: [...new Set([...profile.hazards, 'portage' as const, 'mandatory_takeout' as const])],
      safetyNotes: [reason, ...profile.safetyNotes],
    },
  };
}
