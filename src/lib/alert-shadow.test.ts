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
  attempt: null, decisionGeneration: null, generationSentAt: null, deliveryMethod: 'push' as const,
  updatedAt: new Date(0).toISOString(), lastEvaluatedAt: null,
  lastState: 'below_threshold', belowSince: null, lastTriggeredAt: null,
};
function fixture(storage: JsonStorage, inner = stamp) {
  const detail = { generatedAt: stamp, result: {
    generatedAt: inner, river: { slug: 'test' }, rating: 'Good', score: 85,
    readiness: { status: 'ready' }, confidence: { label: 'High' }, liveData: { overall: 'live' },
  } } as RiverDetailSnapshot;
  return {
    storage, published, now: published + minute, subscribers: [subscriber], audienceKey: new Uint8Array(32).fill(42),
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

const ago = (ms: number) => new Date(published - ms).toISOString();
const attempt = { state: 'rejected' as const, generatedAt: stamp, reservedAt: stamp, recordedAt: null };

it.each([
  ['same rejected generation', { attempt }],
  ['same recorded generation', { attempt: { ...attempt, state: 'recorded' as const } }],
  ['already sent', { generationSentAt: stamp }],
  ['newer decision', { decisionGeneration: ago(-1) }],
  ['unresolved older reservation', { attempt: { ...attempt, state: 'pending' as const, generatedAt: ago(minute) } }],
  ['pending event recovered', { attempt: { ...attempt, state: 'pending' as const, recordedAt: stamp } }],
  ['released just inside cooldown', { attempt: { ...attempt, generatedAt: ago(13 * 60 * minute),
    reservedAt: ago(12 * 60 * minute - 1), state: 'released' as const } }],
] as const)('prevents a new handoff for %s', async (_, patch) => {
  const args = fixture(storage);
  const result = await shadowGeneration({ ...args, now: published, subscribers: [{ ...subscriber, ...patch }] });
  expect(args.outcome).not.toHaveBeenCalled();
  expect(result).toMatchObject({ evaluated: 1, accepted: 0, receipts: 0, unresolved: 0 });
});

it.each([
  ['fresh generation after rejection', { attempt: { ...attempt, generatedAt: ago(minute) } }],
  ['same decision without attempt', { decisionGeneration: stamp }],
  ['released exactly at cooldown', { attempt: { ...attempt, state: 'released' as const,
    generatedAt: ago(13 * 60 * minute), reservedAt: ago(12 * 60 * minute) } }],
] as const)('permits a %s', async (_, patch) => {
  const args = fixture(storage);
  await shadowGeneration({ ...args, now: published, subscribers: [{ ...subscriber, ...patch }] });
  expect(args.outcome).toHaveBeenCalledTimes(1);
});

it('keeps recovered handoffs above threshold and respects newer reservations after a local state exists', async () => {
  async function run(minutes: number, patch: Partial<ShadowSubscriber>, rating = 'Good') {
    const at = published + minutes * minute;
    const iso = new Date(at).toISOString();
    const args = fixture(storage, iso);
    const snapshot = args.snapshots.get('test')!;
    snapshot.generatedAt = iso;
    snapshot.result.rating = rating as typeof snapshot.result.rating;
    return shadowGeneration({ ...args, published: at, now: at, subscribers: [{ ...subscriber, ...patch }] });
  }
  expect(await run(0, { generationSentAt: stamp })).toMatchObject({ priorRecovered: 1, accepted: 0 });
  // Time alone is not a rearm. A sustained low observation is required.
  expect((await run(721, {})).accepted).toBe(0);
  await run(750, {}, 'Fair');
  await run(870, {}, 'Fair');
  const reservation = { ...attempt, generatedAt: ago(-870 * minute), reservedAt: ago(-870 * minute) };
  expect(await run(900, { attempt: { ...reservation, state: 'pending' } })).toMatchObject({ priorPending: 1, accepted: 0 });
  expect((await run(930, { attempt: { ...reservation, state: 'released' } })).accepted).toBe(0);
  expect((await run(960, { registration: 'new' })).accepted).toBe(1);
});

it('does not reuse a claim with different active registrations', async () => {
  const args = fixture(storage);
  await shadowGeneration(args);
  await expect(shadowGeneration({ ...args, subscribers: [{ ...subscriber, id: 'replacement' }] })).rejects.toThrow('Conflicting');
  expect(args.outcome).toHaveBeenCalledTimes(1);
});

it('keeps a new registration from inheriting a simulated trigger', async () => {
  const args = fixture(storage);
  await expect(shadowGeneration(args)).resolves.toMatchObject({ accepted: 1 });
  const next = published + minute;
  const retry = fixture(storage, new Date(next).toISOString());
  retry.snapshots.get('test')!.generatedAt = new Date(next).toISOString();
  const subscribers = [{ ...subscriber, registration: 'fresh' }];
  const renewed = await shadowGeneration({ ...retry, subscribers, published: next, now: next });
  expect(renewed.accepted).toBe(1);
});

it.each(['removed', 'replaced'])('refuses to finish a %s claim', async fault => {
  const args = fixture(storage);
  const name = 'shadow/generations/' + published + '.json';
  const stillActive = async () => {
    if (fault === 'removed') await storage.deleteJson(name);
    else await storage.writeJson(name, { state: 'claimed', published, audienceMac: 'a'.repeat(64) });
    return true;
  };
  await expect(shadowGeneration({ ...args, stillActive })).rejects.toThrow('claim');
  expect((await storage.readJson<{ state: string }>(name))?.state).not.toBe('checked');
});

describe('offline generation checks', () => {
  it('recovers a watermark written before the first durable claim without duplicate attempts', async () => {
    const args = fixture(storage);
    const write = storage.writeJson.bind(storage);
    const failure = vi.spyOn(storage, 'writeJson').mockImplementation(async (key, value, opts) => {
      if (key.startsWith('shadow/generations/')) throw new Error('disk unavailable');
      return write(key, value, opts);
    });
    await expect(shadowGeneration(args)).rejects.toThrow('disk unavailable');
    expect(args.outcome).not.toHaveBeenCalled();
    failure.mockRestore();
    await Promise.all([shadowGeneration(args), shadowGeneration(args)]);
    expect((await shadowGeneration(args)).state).toBe('checked');
    expect(args.outcome).toHaveBeenCalledTimes(1);
  });

  it('finishes a claimed checkpoint with a conditional write, never a blind overwrite', async () => {
    const writes = vi.spyOn(storage, 'writeJson');
    await shadowGeneration(fixture(storage));
    const generation = writes.mock.calls.filter(([key]) => key.startsWith('shadow/generations/'));
    expect(generation).toHaveLength(2);
    expect(generation[0][2]).toEqual({ ifNoneMatch: '*' });
    expect(generation[1][2]?.ifMatch).toBeTruthy();
  });

  it('skips a superseded publication even before the next generation has been evaluated', async () => {
    const args = fixture(storage);
    const current = vi.fn(async () => false);
    const record = await shadowGeneration({ ...args, current });
    expect(args.outcome).not.toHaveBeenCalled();
    expect(record).toMatchObject({ suppressed: 1, reasons: ['publication_changed'] });
  });

  it('records dry-run crossings without inventing provider acceptance or receipts', async () => {
    const args = fixture(storage);
    const result = await shadowGeneration({ ...args, outcome: () => 'dry-run' as const });
    expect(result).toMatchObject({ eligible: 1, wouldSend: 1, accepted: 0, failed: 0, receipts: 0 });
  });

  it.each([
    ['push', -1, true],
    ['push', 0, false],
    ['push', 100, false],
    ['email', 100, true],
  ] as const)('rechecks %s at provider deadline %i ms after subscription lookup', async (deliveryMethod, offset, allowed) => {
    const args = fixture(storage);
    const deadline = args.now + 1000;
    args.snapshots.get('test')!.result.winterValidUntil = new Date(deadline + 900).toISOString();
    const outcome = vi.fn(() => 'dry-run' as const);
    let time = args.now;
    const record = await shadowGeneration({ ...args, subscribers: [{ ...subscriber, deliveryMethod }], outcome,
      clock: () => time, stillActive: async () => { time = deadline + offset; return true; } });
    expect(outcome).toHaveBeenCalledTimes(allowed ? 1 : 0);
    expect(record.wouldSend ?? 0).toBe(allowed ? 1 : 0);
    expect(record.suppressed).toBe(allowed ? 0 : 1);
    expect(record.reasons).toEqual(allowed ? [] : ['eligibility_expired']);
  });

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
