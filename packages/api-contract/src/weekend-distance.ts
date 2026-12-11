export const WEEKEND_DISTANCE_OPTIONS = [
  { label: '100 mi', value: 100 },
  { label: '200 mi', value: 200 },
  { label: '300 mi', value: 300 },
  { label: '500 mi', value: 500 },
  { label: 'Any', value: null },
] as const;

export const DEFAULT_WEEKEND_DISTANCE_LIMIT = 300;

export const WEEKEND_DISTANCE_STORAGE_KEY = 'paddletoday:weekend-distance-limit:v1';

/** A missing or invalid preference uses the caller's default. A stored null means any distance. */
export function parseWeekendDistanceLimit(raw: string | null) {
  if (raw === null) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null) {
      return null;
    }
    if (
      typeof parsed === 'number'
      && WEEKEND_DISTANCE_OPTIONS.some((option) => option.value === parsed)
    ) {
      return parsed;
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export function isWithinWeekendDistanceLimit(distanceMiles: number | null, distanceLimit: number | null) {
  return distanceLimit === null || (distanceMiles !== null && distanceMiles <= distanceLimit);
}
