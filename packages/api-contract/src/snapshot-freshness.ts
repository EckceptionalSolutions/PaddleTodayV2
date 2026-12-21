import { GAUGE_STALE_MINUTES, flowCheckExpired, type FlowGuard } from './flow-guard';
import type { DataFreshness, RiverDetailApiResult, RiverSummaryApiItem } from './index';
import type { DecisionReadinessStatus } from './today-board';

// Scheduled snapshots are expected every 30 minutes. This is the existing
// server policy, shared with clients that retain responses in memory.
export const SNAPSHOT_MAX_AGE_MS = 2 * 60 * 60 * 1000;
export const SNAPSHOT_MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

export function snapshotFreshnessMetadata(snapshot: { generatedAt: string }, now = Date.now()) {
  const timestamp = Date.parse(snapshot.generatedAt);
  if (!Number.isFinite(timestamp)) return null;
  const ageMs = now - timestamp;
  if (ageMs < -SNAPSHOT_MAX_CLOCK_SKEW_MS) return null;
  return { snapshotStatus: ageMs <= SNAPSHOT_MAX_AGE_MS ? 'fresh' as const : 'stale' as const,
    snapshotAgeSeconds: Math.max(0, Math.floor(ageMs / 1000)) };
}

export function staleSnapshotReadiness<T extends { status: DecisionReadinessStatus; label: string; reason: string }>(readiness: T): T {
  if (readiness.status !== 'ready') return readiness;
  return { ...readiness, status: 'withheld', label: 'Not enough data',
    reason: `${readiness.reason} This stored snapshot is stale, so Paddle Today is withholding a current call until the live sources refresh.` };
}

export const WEATHER_STALE_MINUTES = 180;
export { GAUGE_STALE_MINUTES } from './flow-guard';

export function assessmentExpired(route: CurrentCallEvidence, now = Date.now()) {
  return flowCheckExpired(route, now) || (route.winterValidUntil !== undefined && !(Date.parse(route.winterValidUntil) > now));
}

export type CurrentCallEvidence = {
  river?: { slug?: string };
  flowGuard?: FlowGuard;
  winterValidUntil?: string;
  readiness?: { status?: string };
  liveData?: {
    overall?: string; gaugeState?: string; weatherState?: string;
    gauge?: { state?: string }; weather?: { state?: string };
  };
};

/** Whether retained measurements cannot support a current conditions call. */
export function isCurrentCallUnavailable(route: CurrentCallEvidence | null | undefined, now = Date.now()) {
  if (!route) return false;
  if (assessmentExpired(route, now)) return true;
  if (route.readiness?.status === 'withheld') return true;
  const liveData = route.liveData;
  return liveData?.overall !== 'live'
    && (
      liveData?.gaugeState === 'stale'
      || liveData?.weatherState === 'stale'
      || liveData?.gauge?.state === 'stale'
      || liveData?.weather?.state === 'stale'
      || liveData?.overall === 'offline'
    );
}

// An expired assessment withdraws the decision, even on a new publication.
// Only a source's own timestamp can age that source out.
function sourceAt(value: DataFreshness, observedAt: string | undefined | null, now: number, minutes: number, kind: string): DataFreshness {
  const elapsed = now - Date.parse(observedAt ?? '');
  if (value.state === 'unavailable' || !Number.isFinite(elapsed)) return value;
  const ageMinutes = Math.max(0, Math.round(elapsed / 60000));
  const state = elapsed > minutes * 60000 ? 'stale' : value.state;
  const detail = state === 'stale' ? 'The ' + kind + ' reading is older than the freshness target.'
    : 'Latest ' + kind + ' reading is ' + ageMinutes + 'm old.';
  return { state, ageMinutes, detail };
}

export const expiredAssessmentMessage = 'The conditions assessment expired. Refresh before relying on a current call.';

function withdrawCall(item: RiverSummaryApiItem | RiverDetailApiResult) {
  const previous = item.readiness.reason;
  const reason = item.readiness.status === 'skip' ? expiredAssessmentMessage + ' ' + previous
    : previous?.startsWith(expiredAssessmentMessage) ? previous : expiredAssessmentMessage;
  return {
    explanation: reason,
    readiness: { status: 'withheld' as const, label: 'Withheld' as const, reason },
    overall: item.liveData.overall === 'offline' ? 'offline' as const : 'degraded' as const,
  };
}

export function expireSummaryAssessment(item: RiverSummaryApiItem, now: number): RiverSummaryApiItem {
  const { overall, readiness, explanation } = withdrawCall(item);
  const live = item.liveData;
  const gauge = sourceAt({ state: live.gaugeState, ageMinutes: null, detail: live.gaugeDetail },
    item.gaugeObservedAt, now, GAUGE_STALE_MINUTES[item.gaugeProvider ?? 'usgs'], 'gauge');
  const weather = sourceAt({ state: live.weatherState, ageMinutes: null, detail: live.weatherDetail },
    item.weatherObservedAt, now, WEATHER_STALE_MINUTES, 'weather');
  return { ...item, readiness, explanation,
    summary: { ...item.summary, cardText: explanation, shortExplanation: explanation, freshnessText: expiredAssessmentMessage },
    liveData: { ...live, overall, summary: expiredAssessmentMessage,
      gaugeState: gauge.state, gaugeDetail: gauge.detail, weatherState: weather.state, weatherDetail: weather.detail } };
}

export function expireDetailAssessment(item: RiverDetailApiResult, now: number): RiverDetailApiResult {
  const { overall, readiness, explanation } = withdrawCall(item);
  return { ...item, readiness, explanation,
    liveData: { ...item.liveData, overall, summary: expiredAssessmentMessage,
      gauge: sourceAt(item.liveData.gauge, item.gauge?.observedAt ?? item.gaugeObservedAt, now, GAUGE_STALE_MINUTES[item.river.gaugeSource.provider], 'gauge'),
      weather: sourceAt(item.liveData.weather, item.weather?.observedAt ?? item.weatherObservedAt, now, WEATHER_STALE_MINUTES, 'weather') },
    outlooks: item.outlooks.map(o => o.availability !== 'available' ? o : { ...o, availability: 'withheld',
      score: null, rating: null, scoreRange: null, confidence: null, direction: 'uncertain', explanation: expiredAssessmentMessage }),
  };
}
