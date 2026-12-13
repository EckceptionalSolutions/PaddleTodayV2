import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { audiencePath, audienceProof } from './alert-audience';
import { capturePath, capturePins, signCapture, verifyCapture, type Acquisition } from './notification-capture';

const collector = generateKeyPairSync('ed25519'), witness = generateKeyPairSync('ed25519');
const pem = collector.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const pins = capturePins({ collector: pem, witness: witness.publicKey.export({ type: 'spki', format: 'pem' }).toString() });
const key = randomBytes(32), slot = 420_000, generated = slot + 100;
const commit = { generated, writeStarted: generated + 5, published: generated + 10,
  summaryHash: 'a'.repeat(64), detailManifest: 'b'.repeat(64), activeRecipients: null };
const areaSeal = 'c'.repeat(64), audience = audienceProof(generated, [], key);
const ctx = { commit, slot, audience, areaSeal };
const versions = { alerts: 'one', events: 'two', subscriptions: 'three', configuration: 'four', weekend: 'disabled' };
const acquisition = { slot, generated, captureId: '0'.repeat(32), areaEnabled: false, before: versions, after: versions,
  startedAt: generated, finishedAt: commit.published };
const now = commit.published + 10;
function pair(changes: Partial<Acquisition> = {}) {
  const files = new Map<string, unknown>();
  files.set(audiencePath(generated), audience);
  files.set(capturePath('collector', generated), signCapture('collector', ctx, acquisition, collector.privateKey, key, now));
  files.set(capturePath('witness', generated), signCapture('witness', ctx,
    { ...acquisition, captureId: '1'.repeat(32), ...changes }, witness.privateKey, key, now));
  return { kind: 'local' as const, async readJson<T>(path: string) { return files.get(path) as T; } };
}

it('requires two external, distinct Ed25519 public keys', () => {
  for (const bad of [pem, collector.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    generateKeyPairSync('ed448').publicKey.export({ type: 'spki', format: 'pem' }).toString()]) {
    expect(() => capturePins({ collector: pem, witness: bad })).toThrow();
  }
});

it('requires stable versions bracketing the entire write', () => {
  for (const bad of [{ startedAt: generated - 1 }, { startedAt: commit.writeStarted + 1 },
    { finishedAt: commit.published - 1 }, { finishedAt: now + 1 }, { after: { ...versions, alerts: 'changed' } }]) {
    expect(() => pair(bad)).toThrow();
  }
});

it('rejects reused acquisition identity, inconsistent versions, a different setting or swapped sources', async () => {
  const other = { ...versions, events: 'later' };
  for (const bad of [{ captureId: acquisition.captureId }, { before: other, after: other }, { areaEnabled: true }]) {
    await expect(verifyCapture(pair(bad), slot, commit, areaSeal, pins, now)).rejects.toThrow();
  }
  await expect(verifyCapture(pair(), slot, commit, areaSeal,
    { collector: pins.witness, witness: pins.collector }, now)).rejects.toThrow();
});

it('allows later population confirmation but binds all publication details and acquisition times', async () => {
  const source = pair();
  await expect(verifyCapture(source, slot, { ...commit, activeRecipients: 0 }, areaSeal, pins, now))
    .resolves.toMatchObject({ audienceMac: audience.audienceMac, ready: now });
  for (const changed of [{ activeRecipients: 1 }, { manualStartedAt: slot }, { detailManifest: 'd'.repeat(64) },
    { summaryHash: 'e'.repeat(64) }, { writeStarted: generated }]) {
    await expect(verifyCapture(source, slot, { ...commit, ...changed }, areaSeal, pins, now)).rejects.toThrow();
  }
  await expect(verifyCapture(source, slot, commit, areaSeal, pins, now - 1)).rejects.toThrow();
  await expect(verifyCapture(source, slot, commit, '0'.repeat(64), pins, now)).rejects.toThrow();
});
