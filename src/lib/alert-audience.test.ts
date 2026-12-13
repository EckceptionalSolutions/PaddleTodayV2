import { expect, it } from 'vitest';
import { riverAlertDeliveryKey } from './alert-delivery';
import type { RiverAlertEvent, RiverThresholdAlert } from './alerts';
import { exportThresholdRoster, audienceProof, isThresholdEvidenceId, readAudience, snapshotAudience, type ShadowSubscriber } from './alert-audience';

const key = new Uint8Array(32).fill(17);
const a: ShadowSubscriber = { id: 'a'.repeat(32), riverSlug: 'private-route', threshold: 'good',
  attempt: null, decisionGeneration: null, generationSentAt: null, deliveryMethod: 'push' as const,
  updatedAt: new Date(0).toISOString(), lastEvaluatedAt: null,
  isActive: true, registration: 'private-registration', lastState: 'below_threshold', lastTriggeredAt: null };
const b = { ...a, id: 'b'.repeat(32) };
const expected = audienceProof(12, [a, b], key);

it('accepts only exact threshold evidence IDs without trimming or coercion', () => {
  const id = 'alert_c5d053d5-e5d7-463b-a0fb-9693112c4114';
  expect(isThresholdEvidenceId(id)).toBe(true);
  expect(isThresholdEvidenceId(a.id)).toBe(true);
  for (const invalid of [null, [a.id], 'a'.repeat(31), '0'.repeat(33), 'F'.repeat(32),
    id.slice(6), id.toUpperCase(), id.replace('-4', '-1'), id.replace('-a', '-7'), id.replaceAll('-', ''),
    '../' + id, id + '/state.json', id + '\n', ' ' + id, 'alert_' + a.id]) {
    expect(isThresholdEvidenceId(invalid)).toBe(false);
  }
});

it('uses only active registrations, canonical order and normalized optional dates', () => {
  const rows = [{ ...a, isActive: false }, b, { ...a, belowSince: null }];
  expect(audienceProof(12, rows, key)).toEqual(expected);
  expect(audienceProof(12, [], key)).toMatchObject({ recipients: 0 });
  expect(audienceProof(12, [a], key)).not.toEqual(expected);
  expect(() => audienceProof(12, [a, a], key)).toThrow('Invalid shadow roster');
  expect(() => audienceProof(12, [a], key.slice(0, 16))).toThrow('Invalid audience binding');
});

it('ties evidence to one generation, audit key and set of evaluation inputs', () => {
  expect(audienceProof(13, [a, b], key).audienceMac).not.toBe(expected.audienceMac);
  expect(audienceProof(12, [a, b], new Uint8Array(32)).audienceMac).not.toBe(expected.audienceMac);
  for (const change of [{ riverSlug: 'other' }, { registration: 'new' }, { belowSince: new Date(0).toISOString() }]) {
    expect(audienceProof(12, [{ ...a, ...change }, b], key).audienceMac).not.toBe(expected.audienceMac);
  }
});

it('projects the roster before work and keeps raw recipients and contact data outside the proof', () => {
  const privateRow = { ...a, email: 'test@example.invalid', expoPushToken: 'secret' };
  const copy = snapshotAudience([privateRow, b]);
  privateRow.id = 'replaced';
  expect(copy[0]).toEqual(a);
  expect(audienceProof(12, copy, key)).toEqual(expected);
  expect(readAudience({ ...expected, ...privateRow }, 12, 2)).toEqual(expected);
  expect(Object.keys(expected).sort()).toEqual(['audienceMac', 'generated', 'recipients']);
  expect(JSON.stringify(expected)).not.toMatch(/private|secret|example|a{32}/);
  expect(readAudience(expected, 13, 2)).toBeNull();
  expect(readAudience(expected, 12, 1)).toBeNull();
  expect(readAudience({ ...expected, audienceMac: 'missing' }, 12, 2)).toBeNull();
});

const generated = Date.parse('2026-12-10T21:07:00Z');
const generatedAt = new Date(generated).toISOString();
const raw = { ...a, decisionGeneration: generatedAt, email: 'private@example.invalid', expoPushToken: 'destination',
  managementToken: 'private-control', attempt: { key: 'prior-private-key', generatedAt, reservedAt: generatedAt, state: 'pending' } } as unknown as RiverThresholdAlert;
const sent = { alertId: raw.id, sentAt: generatedAt, deliveryStatus: 'failed', deliveryKey: raw.attempt!.key } as RiverAlertEvent;

it('binds private destinations to the subscription and publication without disclosing them', () => {
  for (const deliveryMethod of ['push', 'email'] as const) {
    const signup = { ...raw, deliveryMethod };
    const field = deliveryMethod === 'push' ? 'expoPushToken' : 'email';
    const project = (changes = {}, stamp = generated) =>
      exportThresholdRoster(stamp, [{ ...signup, ...changes }], [], key);
    const first = project();
    expect(first).not.toEqual(project({ [field]: 'changed' }));
    expect(first).not.toEqual(project({}, generated + 1));
    expect(JSON.stringify(first)).not.toMatch(/private@|:.*"destination"/);
    expect(() => project({ [field]: ' ' })).toThrow();
    expect(() => project({ [field]: null })).toThrow();
  }
});

it('projects only the evaluation fields and joins both handoffs before discarding delivery keys', () => {
  const deliveryKey = riverAlertDeliveryKey(raw, { generatedAt });
  const rows = exportThresholdRoster(generated, [raw, { ...raw, isActive: false }], [sent, { ...sent, deliveryKey }]);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ attempt: { state: 'pending', recordedAt: generatedAt }, generationSentAt: generatedAt });
  expect(JSON.stringify(rows)).not.toMatch(/destination|private-control|prior-private-key|private@|deliveryKey|expoPushToken/);
  expect(JSON.stringify(rows)).not.toContain(deliveryKey);
  const copy = snapshotAudience(rows);
  rows[0].attempt!.state = 'rejected';
  expect(copy[0].attempt!.state).toBe('pending');
  expect(audienceProof(generated, copy, key)).not.toEqual(audienceProof(generated, rows, key));
  const noEvents = exportThresholdRoster(generated, [raw], []);
  expect(noEvents[0]).toMatchObject({ generationSentAt: null, attempt: { recordedAt: null } });
  expect(audienceProof(generated, copy, key)).not.toEqual(audienceProof(generated, noEvents, key));
});

it('rejects missing or inconsistent history instead of inferring a clean slate', () => {
  expect(() => exportThresholdRoster(generated, [raw], null!)).toThrow('Missing threshold export');
  expect(() => exportThresholdRoster(generated, [raw], [sent, sent])).toThrow('Invalid threshold event');
  expect(() => exportThresholdRoster(generated, [raw], [{ ...sent, alertId: 'another' }])).toThrow('Conflicting');
  for (const patch of [{ generationSentAt: undefined }, { attempt: undefined }, { decisionGeneration: 'bad' },
    { attempt: { ...raw.attempt, recordedAt: undefined } }, { attempt: { ...raw.attempt, state: 'unknown' } }]) {
    expect(() => audienceProof(generated, [{ ...a, ...patch } as ShadowSubscriber], key)).toThrow('Invalid shadow roster');
  }
});
