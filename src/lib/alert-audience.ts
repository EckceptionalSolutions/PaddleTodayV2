import { createHmac } from 'node:crypto';
import type { RiverThresholdAlert } from './alerts';

// Private, local evidence only. Use an independent capture of the point-in-time
// roster and a random audit key kept outside all exports. Never hash contacts.
export type ShadowSubscriber = Pick<RiverThresholdAlert, 'id' | 'riverSlug' | 'threshold' | 'registration' |
  'isActive' | 'lastState' | 'belowSince' | 'lastTriggeredAt'>;
export type AudienceProof = { generated: number; recipients: number; audienceMac: string };
export const audiencePath = (generated: number) => 'audience/' + generated + '.json';

export function snapshotAudience(rows: readonly ShadowSubscriber[]): ShadowSubscriber[] {
  return rows.map(({ id, riverSlug, threshold, registration, isActive, lastState, belowSince, lastTriggeredAt }) =>
    ({ id, riverSlug, threshold, registration, isActive, lastState, belowSince, lastTriggeredAt }));
}

export function audienceProof(generated: number, rows: readonly ShadowSubscriber[], key: Uint8Array): AudienceProof {
  if (!Number.isSafeInteger(generated) || generated < 0 || !(key instanceof Uint8Array) || key.byteLength !== 32) {
    throw new Error('Invalid audience binding');
  }
  const seen = new Set<string>();
  const text = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
  const instant = (value: unknown) => value === null || (typeof value === 'string' && Number.isFinite(Date.parse(value)));
  const active = [];
  for (const row of rows) {
    if (row.isActive === false) continue;
    if (row.isActive !== true || !text(row.id) || seen.has(row.id) || !text(row.riverSlug) ||
      (row.registration !== undefined && !text(row.registration)) ||
      !['good', 'strong'].includes(row.threshold) || !['below_threshold', 'at_or_above_threshold'].includes(row.lastState) ||
      !instant(row.belowSince ?? null) || !instant(row.lastTriggeredAt)) throw new Error('Invalid shadow roster');
    seen.add(row.id);
    active.push([row.id, row.registration ?? null, row.riverSlug, row.threshold, row.lastState,
      row.belowSince ?? null, row.lastTriggeredAt] as const);
  }
  active.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const audienceMac = createHmac('sha256', key)
    .update(JSON.stringify(['threshold-audience-v1', generated, active])).digest('hex');
  return { generated, recipients: active.length, audienceMac };
}

// Strip any unrelated fields when staging a separate audience export.
export function readAudience(value: unknown, generated: number, recipients: number): AudienceProof | null {
  const proof = value as Partial<AudienceProof> | null;
  if (proof?.generated !== generated || proof.recipients !== recipients || typeof proof.audienceMac !== 'string' ||
    !/^[a-f0-9]{64}$/.test(proof.audienceMac)) return null;
  return { generated, recipients, audienceMac: proof.audienceMac };
}
