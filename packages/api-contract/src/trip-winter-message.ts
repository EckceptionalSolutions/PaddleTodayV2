import type { RiverDetailApiResult } from './index';
import { isRouteLanding } from './route-planning';
import { assessWinterConditions } from './winter-conditions';
import { tripLocalEpoch, type TripPlan } from './trips';
import { snapshotFreshnessMetadata } from './snapshot-freshness';

export function tripWinterMessage(trip: TripPlan, result?: RiverDetailApiResult | null, now = Date.now()) {
  if (!result?.winterTrip || result.river.slug !== trip.route.slug) return null;
  if (snapshotFreshnessMetadata(result, now)?.snapshotStatus !== 'fresh' || (result.winterValidUntil && Date.parse(result.winterValidUntil) <= now)) {
    return 'Winter conditions were last checked ' + result.generatedAt + '. Refresh before launch.';
  }
  const start = tripLocalEpoch(trip.date, trip.launch, trip.timeZone);
  const end = tripLocalEpoch(trip.date, trip.expected, trip.timeZone);
  if (start == null || end == null || end <= start) return 'Set launch and return times to check winter conditions for this trip.';
  if (end <= now) return null;
  const age = now - Date.parse(result.weather?.observedAt ?? '');
  const selected = [trip.route.putInId, trip.route.takeOutId].filter(Boolean);
  const accessKnown = selected.length === 2 && selected.every(id => result.river.accessPoints?.some(point => point.id === id && isRouteLanding(point)));
  const notices = result.winterTrip.notices;
  const winter = assessWinterConditions({ ...result.winterTrip, slug: result.river.slug,
    accessIds: selected, now, window: { start: Math.max(now, start), end },
    weather: result.weather, forecastFresh: age >= -300_000 && age <= 3 * 3_600_000 });
  if (winter?.cap === 49) return 'No-go for this trip · ' + winter.reason;
  if (!accessKnown && notices.some(n => n.accessIds?.length)) return ['Verify both access points against reported obstructions before launch.', winter?.reason].filter(Boolean).join(' ');
  return winter ? 'Verify before launch · ' + winter.reason : null;
}
