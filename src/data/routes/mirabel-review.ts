import type { River } from '../../lib/types';
import { mirabelHolds } from './mirabel-holds.js';

export function reviewMirabelAccess(route: River): River {
  const reason = mirabelHolds[route.slug];
  if (!reason) return route;
  const profile = route.safetyProfile;
  if (!profile) throw new Error('Missing Russian River safety profile for ' + route.slug);
  return {
    ...route,
    scoreEligibility: 'planning',
    statusText: reason,
    safetyProfile: {
      ...profile,
      reviewStatus: 'needs_review',
      hazards: [...new Set([...profile.hazards, 'dam' as const, 'portage' as const, 'mandatory_takeout' as const])],
      safetyNotes: [reason, ...profile.safetyNotes],
    },
  };
}
