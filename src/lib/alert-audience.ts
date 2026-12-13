import { createHmac } from 'node:crypto';
import type { DeliveryAttempt, RiverAlertEvent, RiverThresholdAlert } from './alerts';
import { riverAlertDeliveryKey } from './alert-delivery';

// Private, local evidence only. Each lookup must distinguish "no event" from
// an absent export. Never carry a delivery key, token or address into evidence.
export type ShadowSubscriber = Pick<RiverThresholdAlert, 'id' | 'riverSlug' | 'threshold' | 'registration' |
  'isActive' | 'lastState' | 'belowSince' | 'lastTriggeredAt' | 'deliveryMethod' | 'updatedAt' | 'lastEvaluatedAt'> & {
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
  return { id, riverSlug, threshold, registration, isActive, lastState, belowSince, lastTriggeredAt,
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
  events: readonly RiverAlertEvent[]): ShadowSubscriber[] {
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
    return project({ ...alert, deliveryMethod: alert.deliveryMethod ?? (alert.expoPushToken ? 'push' : 'email'),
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
      row.decisionGeneration, row.generationSentAt, a && [a.state, a.generatedAt, a.reservedAt, a.recordedAt]] as const);
  }
  return active.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
}

// Strip any unrelated fields when staging a separate audience export.
export function readAudience(value: unknown, generated: number, recipients: number): AudienceProof | null {
  const proof = value as Partial<AudienceProof> | null;
  if (proof?.generated !== generated || proof.recipients !== recipients || typeof proof.audienceMac !== 'string' ||
    !/^[a-f0-9]{64}$/.test(proof.audienceMac)) return null;
  return { generated, recipients, audienceMac: proof.audienceMac };
}
