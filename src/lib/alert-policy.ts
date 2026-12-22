import { AlertNotSent } from './alert-delivery';
import type { RiverDetailSnapshot } from './river-snapshots';
import type { RiverAlertState, RiverAlertThreshold } from './alerts';
import type { ScoreRating } from './types';
import { flowCheckExpired, routeAccessBlocker, type RiverSummaryApiItem } from '@paddletoday/api-contract';

export const DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS = 2 * 60 * 60 * 1000;

/** Expo expects epoch seconds. Round down so a push cannot outlive its evidence. */
export function thresholdPushExpiration({ generatedAt, result }: RiverDetailSnapshot, maxSnapshotAgeMs = DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS) {
  const maxAge = Math.min(maxSnapshotAgeMs, DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS);
  return Math.floor(Math.min(
    Date.parse(generatedAt) + maxAge,
    Date.parse(result.generatedAt ?? generatedAt) + maxAge,
    result.flowGuard ? Date.parse(result.flowGuard.validUntil) : Infinity,
    result.winterValidUntil == null ? Infinity : Date.parse(result.winterValidUntil),
  ) / 1000);
}

export type AlertSnapshotIneligibility =
  | 'seasonal_access'
  | 'reported_blockage'
  | 'missing_snapshot'
  | 'stale_snapshot'
  | 'snapshot_not_live'
  | 'low_confidence'
  | 'winter_excluded'
  | 'winter_expired'
  | 'unscored_gauge'
  | 'planning'
  | 'invalid_rating'
  | 'readiness_skip'
  | 'readiness_verify'
  | 'readiness_withheld'
  | 'readiness_unknown'
  | 'below_threshold';

// Only a confirmed low observation can count towards rearming. An unavailable
// call or a high score vetoed by readiness is not evidence of a drop.
export function currentCallBlocker(
  result: RiverSummaryApiItem | RiverDetailSnapshot['result'],
  threshold: RiverAlertThreshold,
  now: Date,
  maxAge = DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS,
  generatedAt = result.generatedAt,
): AlertSnapshotIneligibility | null {
  const access = routeAccessBlocker(result.river?.slug, now.getTime());
  if (access) return access;
  if (result.gaugeContext) return 'unscored_gauge';
  if (flowCheckExpired(result, now.getTime())) return 'stale_snapshot';
  if (result.river?.scoreEligibility === 'planning') return 'planning';
  if (result.winter?.exclude) return 'winter_excluded';
  if (result.winterValidUntil != null && !(Date.parse(result.winterValidUntil) > now.getTime())) return 'winter_expired';
  for (const stamp of [generatedAt, result.generatedAt ?? generatedAt]) {
    const age = now.getTime() - Date.parse(stamp);
    if (!(age >= -5 * 60 * 1000 && age <= maxAge)) return 'stale_snapshot';
  }
  if (result.liveData?.overall !== 'live') return 'snapshot_not_live';
  if (!['High', 'Medium'].includes(result.confidence?.label)) return 'low_confidence';
  if (!['Strong', 'Good', 'Fair', 'No-go'].includes(result.rating)) return 'invalid_rating';
  const status = result.readiness?.status;
  if (status === 'withheld') return 'readiness_withheld';
  if (status !== 'skip' && status !== 'verify' && status !== 'ready') return 'readiness_unknown';
  if (alertStateForRating(result.rating, threshold) === 'below_threshold') return 'below_threshold';
  if (status === 'skip') return 'readiness_skip';
  if (status === 'verify') return 'readiness_verify';
  return null;
}

export function alertSnapshotIneligibility(
  snapshot: RiverDetailSnapshot | null,
  now: Date,
  maxSnapshotAgeMs = DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS,
  threshold: RiverAlertThreshold = 'good',
): AlertSnapshotIneligibility | null {
  if (!snapshot?.result) return 'missing_snapshot';
  return currentCallBlocker(snapshot.result, threshold, now, maxSnapshotAgeMs, snapshot.generatedAt);
}

export function requireAffirmativeAlert(snapshot: RiverDetailSnapshot, threshold: RiverAlertThreshold, now = new Date()) {
  const reason = alertSnapshotIneligibility(snapshot, now, DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS, threshold);
  if (reason) throw new AlertNotSent('Alert blocked by ' + reason);
}

export function initialAlertStateForSnapshot(
  snapshot: RiverDetailSnapshot | null,
  threshold: RiverAlertThreshold,
  now: Date = new Date(),
  maxSnapshotAgeMs: number = DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS,
): RiverAlertState {
  return alertSnapshotIneligibility(snapshot, now, maxSnapshotAgeMs, threshold) ? 'below_threshold' : 'at_or_above_threshold';
}

export function alertStateForRating(
  rating: ScoreRating,
  threshold: RiverAlertThreshold,
): RiverAlertState {
  return ratingRank(rating) >= thresholdRank(threshold)
    ? 'at_or_above_threshold'
    : 'below_threshold';
}

function thresholdRank(threshold: RiverAlertThreshold) {
  return threshold === 'strong' ? 3 : 2;
}

function ratingRank(rating: ScoreRating) {
  if (rating === 'Strong') return 3;
  if (rating === 'Good') return 2;
  if (rating === 'Fair') return 1;
  return 0;
}
