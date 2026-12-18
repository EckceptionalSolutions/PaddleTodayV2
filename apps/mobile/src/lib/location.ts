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
  fixedAt?: number;
  approximate?: boolean;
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


export const DEVICE_FIX_MAX_AGE = 15 * 60_000;

export function needsDeviceFix(location: StoredLocation | null, now = Date.now()) {
  if (location?.source !== 'device') return false;
  const age = now - (location.fixedAt ?? NaN);
  return !Number.isFinite(age) || age < 0 || age >= DEVICE_FIX_MAX_AGE;
}

export function locationDescription(location: StoredLocation, status: string) {
  if (location.source !== 'device') return location.label;
  const prefix = status === 'denied' || status === 'error' || needsDeviceFix(location)
    ? 'Last known' : location.approximate ? 'Approximate' : 'Device';
  return `${prefix} · ${location.label}`;
}
