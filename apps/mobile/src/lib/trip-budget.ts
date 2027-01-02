import { boundedPaddleTimeHours, formatTravelDuration } from '@paddletoday/api-contract';

export const driveLimits = [30, 60, 90, 120] as const;
export const totalLimits = [120, 180, 240, 360, 480] as const;

export interface TripLimits {
  maxDriveMinutes?: number;
  maxTotalMinutes?: number;
}

export function validTripLimits(input: TripLimits) {
  return (input.maxDriveMinutes === undefined || driveLimits.some(n => n === input.maxDriveMinutes))
    && (input.maxTotalMinutes === undefined || totalLimits.some(n => n === input.maxTotalMinutes));
}

// Keep route scores independent. Use the long end of the published range.
// Remaining minutes are available for the shuttle, staging, breaks and delays.
export function tripBudget(limits: TripLimits, drive: number | null, label: string | undefined,
  segment?: { estimatedHours: { max: number } | null } | null) {
  if (!limits.maxDriveMinutes && !limits.maxTotalMinutes) return { matches: true };
  if (drive === null || !Number.isFinite(drive) || drive < 0 ||
    (limits.maxDriveMinutes && drive > limits.maxDriveMinutes)) return { matches: false };
  if (!limits.maxTotalMinutes) return { matches: true };
  const hours = segment ? segment.estimatedHours : boundedPaddleTimeHours(label);
  if (!hours || !Number.isFinite(hours.max) || hours.max <= 0) return { matches: false };
  const remaining = limits.maxTotalMinutes - 2 * drive - Math.ceil(hours.max * 60);
  if (remaining <= 0) return { matches: false };
  const used = formatTravelDuration(limits.maxTotalMinutes - remaining);
  return { matches: true, note: `${used} for both drives and paddling · ${formatTravelDuration(remaining)} left for shuttle, setup and breaks · Verify shuttle` };
}
