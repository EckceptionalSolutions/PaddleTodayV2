import type { River } from '../../lib/types';
import { garvinsFallsHolds } from './garvins-falls-holds.js';

const holds: Readonly<Record<string, string>> = garvinsFallsHolds;

export function reviewMerrimackTransfer(route: River): River {
  const reason = holds[route.slug];
  if (!reason) return route;
  const profile = route.safetyProfile;
  if (!profile) throw new Error('Missing Merrimack safety profile for ' + route.slug);
  return {
    ...route,
    safetyProfile: {
      ...profile,
      reviewStatus: 'needs_review',
      hazards: [...new Set([...profile.hazards, 'portage' as const, 'mandatory_takeout' as const])],
      safetyNotes: [reason, ...profile.safetyNotes],
    },
  };
}
