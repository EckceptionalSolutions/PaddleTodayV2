import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createJsonStorage, type JsonStorage } from './blob-storage';
import type { RiverDetailSnapshot } from './river-snapshots';
import { simulateReceiptPoll } from './alert-shadow-receipts';
import { auditInterval, shadowGeneration, type ShadowSubscriber } from './alert-shadow';

const minute = 60_000;
const published = Date.parse('2026-12-12T10:07:00Z');
const stamp = new Date(published).toISOString();
const subscriber: ShadowSubscriber = {
  id: 'fixture', riverSlug: 'test', threshold: 'good', isActive: true,
  lastState: 'below_threshold', belowSince: null, lastTriggeredAt: null,
};
function fixture(storage: JsonStorage, inner = stamp) {
  const detail = { generatedAt: stamp, result: {
    generatedAt: inner, river: { slug: 'test' }, rating: 'Good', score: 85,
    readiness: { status: 'ready' }, confidence: { label: 'High' }, liveData: { overall: 'live' },
  } } as RiverDetailSnapshot;
  return {
    storage, published, now: published + minute, subscribers: [subscriber],
    snapshots: new Map([['test', detail]]), stillActive: async () => true,
    outcome: vi.fn(() => 'pending' as const),
  };
}

let directory: string;
let storage: JsonStorage;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'pt-shadow-'));
  storage = createJsonStorage({ localDirectory: directory, validate: () => true, label: 'test' });
});
afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('offline generation checks', () => {
  it.each(['winter', 'advice'])('rechecks the %s expiry after a slow subscription lookup', async kind => {
    const args = fixture(storage);
    let time = args.now;
    if (kind === 'winter') args.snapshots.get('test')!.result.winterValidUntil = new Date(published + 5 * minute).toISOString();
    const record = await shadowGeneration({ ...args, clock: () => time,
      stillActive: async () => { time = published + (kind === 'winter' ? 5 : 31) * minute; return true; } });
    expect(args.outcome).not.toHaveBeenCalled();
    expect(record).toMatchObject({ checked: time, suppressed: 1, accepted: 0, reasons: ['eligibility_expired'] });
    const next = published + 32 * minute;
    const retry = fixture(storage);
    const snapshot = retry.snapshots.get('test')!;
    snapshot.generatedAt = snapshot.result.generatedAt = new Date(next).toISOString();
    expect((await shadowGeneration({ ...retry, published: next, now: next })).accepted).toBe(1);
  });

  it('retains the actual finish time and refuses different contents under the same timestamp', async () => {
    const args = { ...fixture(storage), manifest: 'first', clock: () => published + 12 * minute };
    const record = await shadowGeneration(args);
    expect(record.checked).toBe(published + 12 * minute);
    expect(auditInterval(published, published + 13 * minute, published, record)).toContain('consumer_stalled');
    await expect(shadowGeneration({ ...args, manifest: 'replaced' })).rejects.toThrow('Conflicting alert publication');
    expect(args.outcome).toHaveBeenCalledTimes(1);
  });

  it('keeps an impossible finish time unconfirmed, including on retry', async () => {
    const clock = vi.fn().mockReturnValueOnce(published + minute).mockReturnValueOnce(published);
    const args = { ...fixture(storage), clock };
    await expect(shadowGeneration(args)).rejects.toThrow('Invalid alert clock');
    expect((await shadowGeneration(args)).state).toBe('claimed');
    expect(args.outcome).toHaveBeenCalledTimes(1);
  });

  it('rejects a recent detail from a different publication even under a current wrapper', async () => {
    const args = fixture(storage, new Date(published - 30 * minute).toISOString());
    const checkpoint = await shadowGeneration(args);
    expect(args.outcome).not.toHaveBeenCalled();
    expect(checkpoint.reasons).toEqual(['missing_generation_detail']);
    expect(checkpoint.failed).toBe(1);
  });

  it('does not let an early event claim the watermark or displace a valid generation', async () => {
    const args = fixture(storage);
    const future = await shadowGeneration({ ...args, published: published + 30 * minute });
    expect(future.state).toBe('expired');
    expect((await shadowGeneration(args)).accepted).toBe(1);
  });

  it('counts a delayed producer separately from a timely consumer', async () => {
    const checkpoint = await shadowGeneration(fixture(storage));
    expect(auditInterval(published - 11 * minute, published + 15 * minute, published, checkpoint))
      .toEqual(['producer_stalled', 'receipt_pending']);
  });

  it.each([-1, 16, NaN])('rejects impossible completion time %s and preserves the overdue signal', async offset => {
    const checkpoint = await shadowGeneration({ ...fixture(storage), subscribers: [] });
    const issues = auditInterval(published, published + 15 * minute, published,
      { ...checkpoint, checked: published + offset * minute });
    expect(issues).toEqual(['invalid_checkpoint_time', 'consumer_stalled']);
  });

  it('accepts an empty checkpoint exactly at the ten-minute deadline', async () => {
    const checkpoint = await shadowGeneration({ ...fixture(storage), now: published + 10 * minute, subscribers: [] });
    expect(auditInterval(published, published + 15 * minute, published, checkpoint)).toEqual([]);
  });
});

describe('offline settlement', () => {
  it('only polls accepted tickets after the grace period and recovers after throttling and restart', async () => {
    const args = fixture(storage);
    const subscribers = [0, 1, 2, 3].map(i => ({ ...subscriber, id: 'private-' + i }));
    await shadowGeneration({ ...args, subscribers });
    const early = await simulateReceiptPoll(storage, published, args.now + 14 * minute, () => 'ok');
    expect(early).toMatchObject({ polls: 0, pending: 4, deviceConfirmed: null });
    const retry = await simulateReceiptPoll(storage, published, args.now + 15 * minute, 'unavailable');
    expect(retry).toMatchObject({ polls: 1, pending: 4, lookupFailures: 1 });
    const restarted = createJsonStorage({ localDirectory: directory, validate: () => true, label: 'test' });
    const results = ['ok', 'DeviceNotRegistered', 'InvalidCredentials', 'missing'] as const;
    const settled = await simulateReceiptPoll(restarted, published, args.now + 30 * minute, i => results[i]);
    expect(settled).toEqual({
      accepted: 4, receiptOK: 1, receiptFailed: 2, pending: 1, expiredUnknown: 0, invalidDevices: 1,
      configurationFailures: 1, lookupFailures: 1, polls: 2, deviceConfirmed: null,
    });
    const lookup = vi.fn(() => 'ok' as const);
    const [first, second] = await Promise.all([storage, restarted].map(store =>
      simulateReceiptPoll(store, published, args.now + 45 * minute, lookup)));
    expect(first).toEqual(second);
    expect(first).toMatchObject({ pending: 0, polls: 3, receiptOK: 2, deviceConfirmed: null });
    expect(lookup.mock.calls).toEqual([[3]]);
    expect(JSON.stringify(first)).not.toContain('private-');
    await shadowGeneration({ ...args, subscribers });
    expect(args.outcome).toHaveBeenCalledTimes(4);
  });

  it('quarantines an expired missing receipt even if a later poll would succeed', async () => {
    const args = fixture(storage);
    await shadowGeneration(args);
    const expiry = args.now + (24 * 60 + 1) * minute;
    const lookup = vi.fn(() => 'ok' as const);
    const expired = await simulateReceiptPoll(storage, published, expiry, lookup);
    expect(expired).toMatchObject({ expiredUnknown: 1, pending: 0, receiptOK: 0, deviceConfirmed: null });
    expect(await simulateReceiptPoll(storage, published, expiry + minute, lookup)).toEqual(expired);
    expect(lookup).not.toHaveBeenCalled();
  });

  it('refuses remote storage, absent checkpoints and interrupted claims', async () => {
    const args = fixture(storage);
    const poll = () => simulateReceiptPoll(storage, published, args.now, () => 'ok');
    await expect(poll()).rejects.toThrow('checkpoint');
    await expect(shadowGeneration({ ...args, outcome: () => 'crash-after-acceptance' })).rejects.toThrow('interruption');
    await expect(poll()).rejects.toThrow('checkpoint');
    await expect(simulateReceiptPoll({ ...storage, kind: 'blob' }, published, args.now, () => 'ok'))
      .rejects.toThrow('local storage');
  });
});
