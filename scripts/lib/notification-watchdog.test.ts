import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { audiencePath, audienceProof } from '../../src/lib/alert-audience';
import { describe, expect, it } from 'vitest';
import type { LocalReader } from '../../src/lib/alert-publication';
import { producerKey } from '../../src/lib/alert-producer-inventory';
import { areaCheckpointKey, areaProofKey, areaProof } from '../../src/lib/area-shadow';
import { checkpointKey } from '../../src/lib/alert-shadow';
import { capturePath, signCapture } from '../../src/lib/notification-capture';
import { watchAlertProgress } from './notification-watchdog';

const start = Date.UTC(2026, 11, 13);
const slot = start + 420_000, generated = slot + 500, writeStarted = generated + 100;
const commit = { generated, writeStarted, published: writeStarted + 300, summaryHash: 'a'.repeat(64), activeRecipients: null };
const ten = 600_000;
const keys = { collector: generateKeyPairSync('ed25519'), witness: generateKeyPairSync('ed25519') };
const pins = { collector: keys.collector.publicKey, witness: keys.witness.publicKey };
function fixture() {
  const records = new Map<string, unknown>();
  const reader = (): LocalReader => ({ kind: 'local', async readJson<T>(path: string) {
    if (/rosters|raw|latest/.test(path)) throw Error('private');
    return records.get(path) as T ?? null;
  } });
  const scan = (now = slot + 720_000) => watchAlertProgress(reader(), reader(), start, 1, now, pins);
  function sign(row: typeof commit = commit, enabled = false) {
    records.set(producerKey(slot), { slot, pending: [], commits: [row] });
    const key = randomBytes(32);
    const proof = areaProof(row, enabled, [], null, key);
    const audience = audienceProof(generated, [], key);
    records.set(areaProofKey(generated), proof);
    records.set(audiencePath(generated), audience);
    const versions = { alerts: 'a', events: 'b', subscriptions: 'c', configuration: 'd', weekend: enabled ? 'e' : 'disabled' };
    for (const role of ['collector', 'witness'] as const) {
      records.set(capturePath(role, generated), signCapture(role, { slot, commit: row, audience, areaSeal: proof.seal },
        { slot, generated, areaEnabled: enabled, captureId: randomBytes(16).toString('hex'), before: versions, after: versions,
          startedAt: row.writeStarted, finishedAt: row.published }, keys[role].privateKey, key, row.published + 1));
    }
  }
  sign();
  const checked = (at: number) => records.set(checkpointKey(generated), { state: 'checked', published: generated, checked: at });
  checked(commit.published + 200);
  return { scan, records, checked, reader, sign };
}

describe('independent local notification timing', () => {
  it('checks the scheduled slot at ten minutes without assuming a missing slot is empty', async () => {
    const { records, scan } = fixture();
    records.clear();
    expect(await scan(slot + ten)).toMatchObject({ waiting: 1, confirmed: 0, problems: [] });
    expect((await scan(slot + ten + 1)).problems).toEqual([{ slot, stage: 'scheduled', reason: 'missing' }]);
  });
  it('does not let a timely manual publication mask the scheduler', async () => {
    const { sign, scan } = fixture();
    const manual = { ...commit, manualStartedAt: slot };
    sign(manual);
    expect(await scan()).toMatchObject({ confirmed: 1, problems: [{ stage: 'scheduled' }] });
  });
  it('distinguishes a slow producer from a prompt decision', async () => {
    const { sign, scan, checked } = fixture();
    const published = slot + ten + 1;
    sign({ ...commit, published, writeStarted: published - 50 });
    checked(published + 2);
    expect((await scan()).problems).toEqual([{ slot, stage: 'scheduled', reason: 'late' }]);
  });
  it('counts from the start of the write and rereads a disappeared checkpoint', async () => {
    const { records, scan, checked } = fixture();
    checked(writeStarted + ten);
    expect((await scan()).problems).toEqual([]);
    checked(writeStarted + ten + 1);
    expect((await scan()).problems).toEqual([{ slot, generated, stage: 'threshold', reason: 'late' }]);
    records.delete(checkpointKey(generated));
    expect((await scan()).problems).toEqual([{ slot, generated, stage: 'threshold', reason: 'missing' }]);
  });
  it('distinguishes pending, missing capture and claimed threshold work', async () => {
    const { records, scan } = fixture();
    const pending = { generated: generated + 5, summaryHash: commit.summaryHash, activeRecipients: null };
    records.set(producerKey(slot), { slot, pending: [pending], commits: [commit] });
    records.set(checkpointKey(generated), { state: 'claimed', published: generated });
    expect((await scan()).problems.map(p => p.stage)).toEqual(['confirmation', 'threshold']);
    records.delete(capturePath('witness', generated));
    expect((await scan()).problems.map(p => p.stage)).toEqual(['confirmation', 'capture']);
  });
  it('checks both enabled modes and rejects a future timestamp', async () => {
    const { records, scan, sign } = fixture();
    sign(commit, true);
    records.set(areaCheckpointKey(generated, 'today'), { checked: slot + 730_000 });
    expect((await scan()).problems).toEqual([
      { slot, generated, stage: 'today', reason: 'invalid' }, { slot, generated, stage: 'weekend', reason: 'missing' },
    ]);
    for (const mode of ['today', 'weekend'] as const) records.set(areaCheckpointKey(generated, mode), { checked: slot + 1000 });
    expect((await scan()).problems).toEqual([]);
  });
  it('does not report a second copy as another publication or echo private input', async () => {
    const { records, scan } = fixture();
    const second = slot + 1_800_000;
    const row = { ...commit, generated: second, writeStarted: second + 1, published: second + 2, private: 'never-print' };
    for (const n of [slot, second]) records.set(producerKey(n), { slot: n, pending: [], commits: [row] });
    const report = await scan(second + ten + 20);
    expect(report.confirmed).toBe(1);
    expect(report.problems).toContainEqual({ slot: second, stage: 'inventory', reason: 'invalid' });
    expect(JSON.stringify(report)).not.toContain('never-print');
  });
  it('rejects a forged witness even when the timestamp and checkpoint look current', async () => {
    const { records, scan } = fixture();
    const path = capturePath('witness', generated);
    records.set(path, { ...records.get(path) as object, signature: '0'.repeat(128) });
    expect((await scan()).problems).toEqual([{ slot, generated, stage: 'capture', reason: 'invalid' }]);
  });
  it('refuses a remote reader and out-of-window requests', async () => {
    const { reader } = fixture();
    await expect(watchAlertProgress({ ...reader(), kind: 'blob' }, reader(), start, 1, slot, pins)).rejects.toThrow();
    await expect(watchAlertProgress(reader(), reader(), start, 169, slot, pins)).rejects.toThrow();
    await expect(watchAlertProgress(reader(), reader(), start, 1, start - 1, pins)).rejects.toThrow();
  });
});
