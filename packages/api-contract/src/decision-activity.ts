import { flowCheckExpired } from './flow-guard';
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
    && !flowCheckExpired(result, now)
    && (result.winterValidUntil === undefined || Date.parse(result.winterValidUntil) > now)
    && Number.isFinite(result.score) && result.score >= 0 && result.score <= 100
    && ['ready', 'verify', 'skip'].includes(result.readiness?.status)
    && result.liveData?.overall === 'live' && effectiveRiverLiveData(result, { now }).overall === 'live';
}

const returnWindowDays = 28;

function utcDay(now: number) {
  return now >= 86_400_000 && Number.isFinite(new Date(now).getTime())
    ? Math.floor(now / 86_400_000) : undefined;
}

// A delayed callback or clock rollback must not reopen an already counted day.
// Treat dates beyond the return window as corrupt so one bad clock cannot
// suppress tracking indefinitely.
function recentFuture(previous: number | undefined, today: number) {
  return previous !== undefined && previous > today && previous - today <= returnWindowDays;
}

// One coarse local value for all routes. Never send the day or derive a user id.
export function decisionVisit(previous: string | null, now: number) {
  const today = utcDay(now);
  const prior = previous && /^[1-9]\d*$/.test(previous) ? Number(previous) : undefined;
  if (today === undefined || recentFuture(prior, today)) {
    return { day: previous ?? '', changed: false, returning: false };
  }
  const day = String(today);
  const elapsed = prior === undefined ? NaN : today - prior;
  return { day, changed: previous !== day, returning: elapsed >= 1 && elapsed <= returnWindowDays };
}

// One instance per mounted route. A later foreground visit or explicit retry
// can qualify. A timer crossing midnight cannot start a new visit on its own.
export function createDecisionDisplay() {
  let requestedDay: number | undefined;
  let countedDay: number | undefined;
  return (requested: boolean, eligible: boolean, now = Date.now()) => {
    const day = utcDay(now);
    if (day === undefined || recentFuture(requestedDay, day)) return false;
    if (requested) requestedDay = day;
    if (!eligible || requestedDay !== day || countedDay === day || recentFuture(countedDay, day)) return false;
    countedDay = day;
    return true;
  };
}
