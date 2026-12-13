import { expect, it } from 'vitest';
import { audienceProof, readAudience, snapshotAudience, type ShadowSubscriber } from './alert-audience';

const key = new Uint8Array(32).fill(17);
const a: ShadowSubscriber = { id: 'a'.repeat(32), riverSlug: 'private-route', threshold: 'good',
  isActive: true, registration: 'private-registration', lastState: 'below_threshold', lastTriggeredAt: null };
const b = { ...a, id: 'b'.repeat(32) };
const expected = audienceProof(12, [a, b], key);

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
