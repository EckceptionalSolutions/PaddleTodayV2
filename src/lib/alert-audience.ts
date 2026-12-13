import { createHmac } from 'node:crypto';
import type { DeliveryAttempt, RiverAlertEvent, RiverThresholdAlert } from './alerts';
import { riverAlertDeliveryKey } from './alert-delivery';

// Private, local evidence only. Each lookup must distinguish "no event" from
// an absent export. Never carry a delivery key, token or address into evidence.
export type ShadowSubscriber = Pick<RiverThresholdAlert, 'id' | 'riverSlug' | 'threshold' | 'registration' |
  'isActive' | 'lastState' | 'belowSince' | 'lastTriggeredAt' | 'deliveryMethod' | 'updatedAt' | 'lastEvaluatedAt'> & {
  destinationBinding?: string;
  decisionGeneration: string | null;
  attempt: (Omit<DeliveryAttempt, 'key'> & { recordedAt: string | null }) | null;
  generationSentAt: string | null;
};
export type AudienceProof = { generated: number; recipients: number; audienceMac: string };
export const audiencePath = (generated: number) => 'audience/' + generated + '.json';

// Private exports retain the original ID for event joins and replay. Do not
// trim or rewrite either app-issued UUIDs or existing 32-hex fixture IDs.
export function isThresholdEvidenceId(value: unknown): value is string {
  return typeof value === 'string' &&
    /^(?:[a-f0-9]{32}|alert_[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(value);
}

function project(row: ShadowSubscriber): ShadowSubscriber {
  const { id, riverSlug, threshold, registration, isActive, lastState, belowSince, lastTriggeredAt,
    updatedAt, lastEvaluatedAt, deliveryMethod, decisionGeneration, generationSentAt, attempt } = row;
  return { id, destinationBinding: row.destinationBinding, riverSlug, threshold, registration, isActive, lastState, belowSince, lastTriggeredAt,
    updatedAt, lastEvaluatedAt, deliveryMethod, decisionGeneration, generationSentAt,
    attempt: attempt && { state: attempt.state, generatedAt: attempt.generatedAt, reservedAt: attempt.reservedAt,
      recordedAt: attempt.recordedAt } };
}

export function snapshotAudience(rows: readonly ShadowSubscriber[]): ShadowSubscriber[] {
  return rows.map(project);
}

const instant = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const nullable = (value: unknown) => value === null || instant(value);
const text = (value: unknown) => typeof value === 'string' && value.trim().length > 0;

// Join independent private alert and event exports before discarding provider
// identifiers. A failed receipt still proves a prior handoff. A new opt-in
// cannot reuse the same generation's delivery key.
export function exportThresholdRoster(generated: number, alerts: readonly RiverThresholdAlert[],
  events: readonly RiverAlertEvent[], key?: Uint8Array): ShadowSubscriber[] {
  if (!Array.isArray(alerts) || !Array.isArray(events)) throw new Error('Missing threshold export');
  const byKey = new Map<string, RiverAlertEvent>();
  for (const event of events) {
    if (event.deliveryKey == null) continue; // Legacy events without a delivery key.
    if (!text(event.deliveryKey) || byKey.has(event.deliveryKey) || !instant(event.sentAt)) {
      throw new Error('Invalid threshold event');
    }
    byKey.set(event.deliveryKey, event);
  }
  const at = (id: string, key: string) => {
    if (!text(key)) throw new Error('Invalid threshold attempt');
    const event = byKey.get(key);
    if (event && event.alertId !== id) throw new Error('Conflicting threshold event');
    return event?.sentAt ?? null;
  };
  const generatedAt = new Date(generated).toISOString();
  const rows = alerts.filter(alert => alert.isActive !== false).map(alert => {
    const prior = alert.attempt;
    const deliveryMethod = alert.deliveryMethod ?? (alert.expoPushToken ? 'push' : 'email');
    let destinationBinding: string | undefined;
    if (key) {
      if (key.byteLength !== 32 || !text(deliveryMethod === 'push' ? alert.expoPushToken : alert.email)) {
        throw Error('Missing threshold destination');
      }
      // Bind the same private fields as sameAlertVersion, without exporting a
      // token, address, or stable cross-generation destination identifier.
      destinationBinding = createHmac('sha256', key).update(JSON.stringify([
        'threshold-destination-v1', generated, alert.id, deliveryMethod, alert.email, alert.expoPushToken,
      ])).digest('hex');
    }
    return project({ ...alert, deliveryMethod, destinationBinding,
      decisionGeneration: alert.decisionGeneration ?? null,
      generationSentAt: at(alert.id, riverAlertDeliveryKey(alert, { generatedAt })),
      attempt: prior ? { ...prior, recordedAt: at(alert.id, prior.key) } : null });
  });
  canonicalAudience(rows);
  return rows;
}

export function audienceProof(generated: number, rows: readonly ShadowSubscriber[], key: Uint8Array): AudienceProof {
  if (!Number.isSafeInteger(generated) || generated < 0 || !(key instanceof Uint8Array) || key.byteLength !== 32) {
    throw new Error('Invalid audience binding');
  }
  const active = canonicalAudience(rows);
  const audienceMac = createHmac('sha256', key)
    .update(JSON.stringify(['threshold-audience-v2', generated, active])).digest('hex');
  return { generated, recipients: active.length, audienceMac };
}

function canonicalAudience(rows: readonly ShadowSubscriber[]) {
  const seen = new Set<string>();
  const active = [];
  for (const row of rows) {
    if (row.isActive === false) continue;
    const a = row.attempt;
    if (row.isActive !== true || !text(row.id) || seen.has(row.id) || !text(row.riverSlug) ||
      (row.destinationBinding !== undefined && !hasDestinationBinding(row)) ||
      (row.registration !== undefined && !text(row.registration)) ||
      !['good', 'strong'].includes(row.threshold) || !['below_threshold', 'at_or_above_threshold'].includes(row.lastState) ||
      !nullable(row.belowSince ?? null) || !nullable(row.lastTriggeredAt) || !instant(row.updatedAt) ||
      !nullable(row.lastEvaluatedAt) || !nullable(row.decisionGeneration) || !nullable(row.generationSentAt) ||
      !['push', 'email'].includes(row.deliveryMethod) ||
      (a !== null && (!a || !['pending', 'recorded', 'rejected', 'released'].includes(a.state) ||
        !instant(a.generatedAt) || !instant(a.reservedAt) || !nullable(a.recordedAt)))) throw new Error('Invalid shadow roster');
    seen.add(row.id);
    active.push([row.id, row.registration ?? null, row.riverSlug, row.threshold, row.lastState,
      row.belowSince ?? null, row.lastTriggeredAt, row.deliveryMethod, row.updatedAt, row.lastEvaluatedAt,
      row.decisionGeneration, row.generationSentAt, a && [a.state, a.generatedAt, a.reservedAt, a.recordedAt],
      ...(row.destinationBinding ? [row.destinationBinding] : [])] as const);
  }
  return active.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
}

export function hasDestinationBinding(row: ShadowSubscriber) {
  return typeof row.destinationBinding === 'string' && /^[a-f0-9]{64}$/.test(row.destinationBinding);
}

type Refresh = { generated: number; startedAt: number; observedAt: number; members: ShadowSubscriber[] };
export type ThresholdRefreshProof = Pick<Refresh, 'startedAt' | 'observedAt'> & { seal: string };
export type ThresholdRefresh = Refresh & ThresholdRefreshProof;

export function validThresholdRefreshProof(proof: ThresholdRefreshProof | undefined, ready: number, checked: number) {
  return !!proof && typeof proof.seal === 'string' && /^[a-f0-9]{64}$/.test(proof.seal) &&
    Number.isSafeInteger(proof.startedAt) && Number.isSafeInteger(proof.observedAt) &&
    ready <= proof.startedAt && proof.startedAt <= proof.observedAt &&
    proof.observedAt <= checked && checked - proof.startedAt <= 60_000;
}

// The initial signed roster determines the population. A subsequent private
// copy can only veto an existing crossing. Never persist its members in a checkpoint.
export function thresholdRefresh(data: Refresh, key: Uint8Array): ThresholdRefresh {
  const { generated, startedAt, observedAt, members } = data;
  if (!Array.isArray(members) || members.some(row => !isThresholdEvidenceId(row.id) || !row.isActive ||
      !hasDestinationBinding(row) || [row.updatedAt, row.lastEvaluatedAt, row.lastTriggeredAt, row.belowSince,
        row.generationSentAt, row.decisionGeneration, row.attempt?.generatedAt, row.attempt?.reservedAt,
        row.attempt?.recordedAt].some(t => t != null && !(Date.parse(t) >= 0 && Date.parse(t) <= observedAt)))) {
    throw Error('Invalid threshold refresh');
  }
  const { audienceMac } = audienceProof(generated, members, key);
  const seal = createHmac('sha256', key).update(JSON.stringify([
    'threshold-refresh-v1', generated, startedAt, observedAt, audienceMac,
  ])).digest('hex');
  const proof = { startedAt, observedAt, seal };
  if (!validThresholdRefreshProof(proof, generated, observedAt)) throw Error('Invalid threshold refresh time');
  return { generated, ...proof, members: snapshotAudience(members) };
}

// Strip any unrelated fields when staging a separate audience export.
export function readAudience(value: unknown, generated: number, recipients: number): AudienceProof | null {
  const proof = value as Partial<AudienceProof> | null;
  if (proof?.generated !== generated || proof.recipients !== recipients || typeof proof.audienceMac !== 'string' ||
    !/^[a-f0-9]{64}$/.test(proof.audienceMac)) return null;
  return { generated, recipients, audienceMac: proof.audienceMac };
}
