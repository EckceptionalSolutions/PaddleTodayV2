import type { RiverDetailResponse } from './index';
import { effectiveRiverLiveData } from './river-detail-readiness-view-model';
import { snapshotFreshnessMetadata } from './snapshot-freshness';

export const decisionDayKey = 'paddletoday:decision-day:v1';

// Only a presented, usable current call qualifies. This never changes a rating.
export function currentDecision(payload: RiverDetailResponse | undefined, slug: string, now = Date.now()) {
  const result = payload?.result;
  return !!slug && !!result && result.river?.slug === slug && result.river.scoreEligibility !== 'planning'
    && payload.snapshotStatus !== 'stale'
    && snapshotFreshnessMetadata(result, now)?.snapshotStatus === 'fresh'
    && (result.winterValidUntil === undefined || Date.parse(result.winterValidUntil) > now)
    && Number.isFinite(result.score) && result.score >= 0 && result.score <= 100
    && ['ready', 'verify', 'skip'].includes(result.readiness?.status)
    && result.liveData?.overall === 'live' && effectiveRiverLiveData(result, { now }).overall === 'live';
}

// One coarse local value for all routes. Never send the day or derive a user id.
export function decisionVisit(previous: string | null, now: number) {
  const today = Math.floor(now / 86_400_000);
  const day = String(today);
  const elapsed = previous && /^[1-9]\d*$/.test(previous) ? today - Number(previous) : NaN;
  return { day, changed: previous !== day, returning: elapsed >= 1 && elapsed <= 28 };
}
