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
  return location.source === 'device' ? `${location.label} · ${deviceFixDescription(location, status)}` : location.label;
}

export function deviceFixDescription(location: StoredLocation, status: string) {
  const stale = status === 'denied' || status === 'error' || needsDeviceFix(location);
  const source = stale ? (location.approximate ? 'Last known, approximate' : 'Last known')
    : location.approximate ? 'Approximate' : 'Device';
  const fixedAt = location.fixedAt;
  if (!fixedAt || !Number.isFinite(fixedAt) || fixedAt > Date.now()) return source;
  const fix = new Date(fixedAt);
  const time = fix.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const day = fix.toDateString() === new Date().toDateString() ? '' : fix.toLocaleDateString() + ' ';
  return `${source} · ${day}${time}`;
}
