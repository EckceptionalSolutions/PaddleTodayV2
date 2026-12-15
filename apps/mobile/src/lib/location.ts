import {
  distanceMiles,
  distancePenalty,
  estimateTravelMinutes,
  formatTravelDuration,
} from '@paddletoday/api-contract';

export interface StoredLocation {
  latitude: number;
  longitude: number;
  label: string;
  source: 'device' | 'search';
}

export { distanceMiles, distancePenalty, estimateTravelMinutes };

export function hasValidLocationCoordinates(value: { latitude?: unknown; longitude?: unknown } | null | undefined): value is { latitude: number; longitude: number } {
  return Boolean(value && typeof value.latitude === 'number' && Number.isFinite(value.latitude)
    && value.latitude >= -90 && value.latitude <= 90
    && typeof value.longitude === 'number' && Number.isFinite(value.longitude)
    && value.longitude >= -180 && value.longitude <= 180);
}

export function formatTravelTime(minutes: number) {
  const duration = formatTravelDuration(minutes);
  return duration === null ? 'Distance unavailable' : `${duration} away`;
}

