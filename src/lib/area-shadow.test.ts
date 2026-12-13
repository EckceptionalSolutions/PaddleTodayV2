import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { areaRefresh, areaArchiveKey, areaCheckpointKey, areaProof, areaProofKey, collectCombinedCoverage, observeOpenArea,
  type AreaMember } from './area-shadow';
import { checkpointKey, type ShadowCheckpoint } from './alert-shadow';
import { observeNotificationGeneration } from './alert-open-observer';
import { capturePath, capturePins, signCapture } from './notification-capture';
import { audiencePath, audienceProof, thresholdRefresh } from './alert-audience';
import { closeProducerSlot, producerCommit, producerKey } from './alert-producer-inventory';
import { observeOpenPublication, recordPublicationHour } from './alert-generation-owner';
import { BlobPreconditionError, type JsonStorage } from './blob-storage';

vi.mock('./area-notification-push', () => { throw new Error('No push dependency allowed'); });
beforeEach(() => vi.stubGlobal('fetch', vi.fn(() => { throw new Error('No network'); })));
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

const minute = 60_000, hour = 60 * minute;
const start = Date.parse('2026-12-10T21:00:00Z'); // Thursday at 3pm Central, both windows open.
const catalog = { revision: 'fixture', slugs: ['sample'] };
const key = new Uint8Array(32).fill(42);
const member: AreaMember = { bindings: { today: '1'.repeat(64), weekend: '2'.repeat(64) }, id: 'private-member', registration: 'private-registration', isActive: true,
  todayEnabled: true, weekendEnabled: true, hasDestination: true, timeZone: 'America/Chicago', latitude: 44.003,
  longitude: -93, maxTravelMinutes: 120, lastTodaySentAt: null, lastWeekendKey: null, routeHistory: [] };

function local(): JsonStorage {
  const rows = new Map<string, string>();
  const read = (key: string) => JSON.parse(rows.get(key) ?? 'null');
  return {
    kind: 'local',
    async readJson(key) { return read(key); },
    async readJsonWithEtag(key) { return { value: read(key), etag: rows.get(key) ?? null }; },
    async writeJson(key, value, options) {
      if ((options?.ifNoneMatch && rows.has(key)) || (options?.ifMatch && rows.get(key) !== options.ifMatch)) {
        throw new BlobPreconditionError();
      }
      rows.set(key, JSON.stringify(value));
    },
    async deleteJson(key) { rows.delete(key); },
    async listJsonNames(prefix = '') { return [...rows.keys()].filter(name => name.startsWith(prefix)); },
    async listJsonPage() { throw new Error('unused'); },
  };
}

async function fixture(storage = local(), i = 0, active = [member], enabled = true, thresholdCount: 0 | 1 = 1, expire = false) {
  const slot = start + (7 + 30 * i) * minute;
  const generated = slot + 100;
  const generatedAt = new Date(generated).toISOString();
  const row = { ...(expire ? { winterValidUntil: new Date(generated + 2 * minute).toISOString() } : {}), generatedAt, river: { slug: 'sample', latitude: 44, longitude: -93 }, rating: 'Good', score: 88,
    readiness: { status: 'ready' }, confidence: { label: 'High' }, liveData: { overall: 'live' },
    scoreBreakdown: { riverQuality: 85, windAdjustment: 2, temperatureAdjustment: 1, rainAdjustment: 0, comfortAdjustment: 0 },
    gaugeBandLabel: 'In range', gauge: { current: 7.1, unit: 'ft' }, weather: null };
  const summary = { generatedAt, catalog: { revision: catalog.revision, scoredRoutes: 1 }, rivers: [row], riverCount: 1 };
  const weekend = { generatedAt, riverCount: 1, withheldCount: 0, rivers: [{ ...row, current: { score: 88, rating: 'Good' },
    weekend: { forecastStartDate: '2026-12-12', forecastEndDate: '2026-12-13', rating: 'Good', score: 85, confidence: 'High' } }] };
  const producer = local(), latest = local();
  const commit = { ...producerCommit(summary, generated + 1000, thresholdCount), writeStarted: generated + 500 };
  const clock = () => generated + minute;
  await producer.writeJson(producerKey(slot), { slot, pending: [], commits: [commit] });
  await producer.writeJson('raw/' + generated + '/summary.json', summary);
  await producer.writeJson('raw/' + generated + '/details/sample.json', { generatedAt, result: row });
  await latest.writeJson('summary.json', summary);
  await latest.writeJson('weekend-summary.json', weekend);
  const subscribers = thresholdCount === 0 ? [] : [{ destinationBinding: 'a'.repeat(64), id: 'a'.repeat(32), riverSlug: 'sample', threshold: 'good' as const,
    attempt: null, decisionGeneration: null, generationSentAt: null, deliveryMethod: 'push' as const,
    updatedAt: new Date(0).toISOString(), lastEvaluatedAt: null,
    isActive: true, lastState: 'below_threshold' as const, lastTriggeredAt: null }];
  await storage.writeJson(audiencePath(generated), audienceProof(generated, subscribers, key));
  await storage.writeJson(areaProofKey(generated), areaProof(commit, enabled, active, weekend, key));
  const common = { latest, producer, storage, generated, catalog, slot, clock };
  const route = () => observeOpenPublication({ ...common, audienceKey: key, subscribers, stillActive: async () => true });
  const closedAt = slot + 30 * minute;
  const close = () => closeProducerSlot(storage, { slot, closedAt, commitCount: 1, commits: [commit] });
  const args = { ...common, active, key, mode: 'today' as const };
  const today = () => observeOpenArea(args);
  const outlook = () => observeOpenArea({ ...args, mode: 'weekend' });
  await producer.writeJson('rosters/threshold/' + generated + '.json', subscribers);
  await producer.writeJson('rosters/area/' + generated + '.json', active);
  await latest.writeJson('threshold.json', subscribers);
  const refresh = async (members = active, at = clock(), enabled = true) =>
    latest.writeJson('area.json', areaRefresh({ generated, startedAt: at, observedAt: at, enabled, members }, key));
  await refresh();
  return { ...args, refresh, commit, weekend, closedAt, close, route, today, outlook, subscribers, enabled };
}

const identities = { collector: generateKeyPairSync('ed25519'), witness: generateKeyPairSync('ed25519') };
const pins = capturePins({
  collector: identities.collector.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  witness: identities.witness.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
});

async function signFixture(f: Awaited<ReturnType<typeof fixture>>) {
  const { slot, generated, commit, enabled, active, weekend, subscribers, storage } = f;
  await f.latest.writeJson('threshold.json', thresholdRefresh({
    generated, startedAt: f.clock(), observedAt: f.clock(), members: subscribers,
  }, key));
  const versions = { alerts: 'a', events: 'b', subscriptions: 'c', configuration: 'd', weekend: 'e' };
  const context = { slot, commit, audience: audienceProof(generated, subscribers, key),
    areaSeal: areaProof(commit, enabled, active, weekend, key).seal };
  for (const role of ['collector', 'witness'] as const) {
    const receipt = signCapture(role, context, { slot, generated, areaEnabled: enabled,
      captureId: randomBytes(16).toString('hex'), before: versions, after: versions,
      startedAt: commit.writeStarted, finishedAt: commit.published }, identities[role].privateKey, key, commit.published + 1);
    await storage.writeJson(capturePath(role, generated), receipt);
  }
}

it('only vetoes original candidates and checks fresh history separately for each mode', async () => {
  for (const [changes, today, weekend] of [
    [[], 0, 0], [[{ ...member, id: 'other' }], 0, 0],
    [[{ ...member, registration: 'changed' }], 0, 0],
    [[{ ...member, bindings: { today: '3'.repeat(64), weekend: member.bindings!.weekend } }], 0, 1],
    [[{ ...member, latitude: 44.004 }], 0, 0],
    [[{ ...member, hasDestination: false }], 0, 0],
    [[{ ...member, todayEnabled: false }], 0, 1],
    [[{ ...member, lastWeekendKey: '2026-12-12' }], 1, 0],
    [[{ ...member, todayAttempt: { state: 'pending' as const, window: '2026-12-10', generatedAt: new Date(start).toISOString() } }], 0, 1],
    [[{ ...member, routeHistory: [{ slug: 'sample', at: start }] }], 0, 1],
    [[{ ...member, routeHistory: [{ slug: 'other', at: start }] }, { ...member, id: 'other' }], 1, 1],
  ] satisfies [AreaMember[], number, number][]) {
    const f = await fixture();
    await signFixture(f);
    await f.refresh(changes);
    const result = await observeNotificationGeneration({ ...f, pins });
    expect(result).toMatchObject({ timely: true, threshold: { wouldSend: 1 },
      today: { evaluated: 1, inWindow: 1, wouldSend: today, suppressed: 1 - today },
      weekend: { evaluated: 1, inWindow: 1, wouldSend: weekend, suppressed: 1 - weekend } });
  }
});

it('withholds credit for unavailable or stale rechecks, retries incomplete modes and seals final evidence', async () => {
  const f = await fixture();
  await signFixture(f);
  const observe = () => observeNotificationGeneration({ ...f, pins });
  const row = (await f.latest.readJson<Record<string, unknown>>('area.json'))!;
  for (const invalid of [null, {}, { ...row, generated: f.generated + 1 }, { ...row, members: [] }, { ...row, enabled: false }]) {
    await f.latest.writeJson('area.json', invalid);
    expect(await observe()).toMatchObject({ timely: false, today: { status: 'unverified' }, weekend: { status: 'unverified' } });
    expect(await f.storage.readJson(areaCheckpointKey(f.generated, 'today'))).toBeNull();
  }
  await f.refresh([member], f.commit.published);
  expect((await observe()).timely).toBe(false);
  await f.refresh([member], f.clock() + 1);
  expect((await observe()).timely).toBe(false);
  await f.refresh();
  expect((await observeNotificationGeneration({ ...f, pins, clock: () => f.clock() + minute + 1 })).timely).toBe(false);
  await f.refresh([member], f.clock(), false);
  const first = await observe();
  expect(first).toMatchObject({ timely: true, today: { wouldSend: 0, suppressed: 1 }, weekend: { wouldSend: 0, suppressed: 1 } });
  await f.latest.deleteJson('area.json');
  expect(await observeNotificationGeneration({ ...f, pins, clock: () => f.generated + 12 * minute })).toEqual(first);
  await f.close();
  const audit = () => collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key, pins);
  expect((await audit()).combined.checked).toBe(1);
  const path = areaCheckpointKey(f.generated, 'today');
  const stored = await f.storage.readJson<Record<string, unknown>>(path);
  expect(JSON.stringify(stored)).not.toMatch(/private-|44\.003|routeHistory/);
  await f.storage.writeJson(path, { ...stored, refresh: undefined });
  expect((await audit()).combined.checked).toBe(0);
  expect((await observe()).today.status).toBe('unverified');
});

it('withholds mixed versions and completes only missing decisions on a stable retry', async () => {
  const f = await fixture();
  await signFixture(f);
  const latest = { ...f.latest, readEtag: async (name: string) =>
    name === 'area.json' ? 'replaced' : (await f.latest.readJsonWithEtag(name)).etag };
  expect(await observeNotificationGeneration({ ...f, pins, latest })).toMatchObject({ timely: false,
    threshold: { status: 'timely' }, today: { status: 'unverified' }, weekend: { status: 'unverified' } });
  await f.refresh([]);
  expect(await observeNotificationGeneration({ ...f, pins })).toMatchObject({ timely: true,
    today: { wouldSend: 0, suppressed: 1 }, weekend: { wouldSend: 0, suppressed: 1 } });
});

it('charges final processing time and refuses a provider deadline rounded down to the second', async () => {
  const f = await fixture(local(), 0, [member], true, 1, true);
  const end = f.generated + 2 * minute - 100;
  let ticks = 0;
  // The nominal winter instant is 100 ms later than the last provider second.
  const result = await observeOpenArea({ ...f, clock: () => ++ticks < 4 ? f.clock() : end });
  expect(result).toMatchObject({ checked: end, suppressed: 1, wouldSend: 0 });
});

it('checks expiry and cancellation after board verification, then replays without mutable state', async () => {
  for (const expires of [true, false]) {
    const f = await fixture(local(), 0, [member], true, 1, expires);
    await signFixture(f);
    let at = f.clock();
    const latest = { ...f.latest, readEtag: async (name: string) => {
      if (name === 'summary.json') {
        at = f.generated + 2 * minute;
        await f.refresh(expires ? [member] : [], at);
      }
      return (await f.latest.readJsonWithEtag(name)).etag;
    } };
    const result = await observeNotificationGeneration({ ...f, latest, pins, clock: () => at });
    expect(result).toMatchObject({ timely: true, today: { wouldSend: 0, suppressed: 1 }, weekend: { wouldSend: 0, suppressed: 1 } });
    await f.latest.deleteJson('area.json');
    expect(await observeNotificationGeneration({ ...f, pins, clock: () => f.generated + 12 * minute })).toEqual(result);
  }
});

it('requires a fresh cancellation export for signed subscriptions before claiming a crossing', async () => {
  const f = await fixture();
  await signFixture(f);
  await f.latest.writeJson('threshold.json', f.subscribers);
  const result = await observeNotificationGeneration({ ...f, pins });
  expect(result.threshold.status).toBe('unverified');
  expect(await f.storage.readJson(checkpointKey(f.generated))).toBeNull();
});

it('rejects retimed, stale, premature, cross-generation and changed private threshold copies before claim', async () => {
  const f = await fixture();
  await signFixture(f);
  const observe = () => observeNotificationGeneration({ ...f, pins });
  const make = (at = f.clock(), generated = f.generated, members = f.subscribers) =>
    thresholdRefresh({ generated, startedAt: at, observedAt: at, members }, key);
  for (const value of [null, make(f.clock(), f.generated + 1), make(f.commit.published), make(f.clock() + 1),
    { ...make(), members: [] }, { ...make(), startedAt: f.clock() - 1 }, { ...make(), seal: '0'.repeat(64) }]) {
    await f.latest.writeJson('threshold.json', value);
    expect((await observe()).threshold.status).toBe('unverified');
    expect(await f.storage.readJson(checkpointKey(f.generated))).toBeNull();
  }
  const changed = make(f.clock(), f.generated, [{ ...f.subscribers[0], destinationBinding: 'b'.repeat(64) }]);
  await f.latest.writeJson('threshold.json', changed);
  const delayed = { ...f, pins, clock: () => f.clock() + minute + 1 };
  expect((await observeNotificationGeneration(delayed)).threshold.status).toBe('unverified');
  expect(await f.storage.readJson(checkpointKey(f.generated))).toBeNull();
  const first = await observe();
  expect(first).toMatchObject({ timely: true, threshold: { evaluated: 1, suppressed: 1, wouldSend: 0 } });
  await f.latest.deleteJson('threshold.json');
  expect(await observeNotificationGeneration(delayed)).toEqual(first);
  await f.close();
  const audit = () => collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key, pins);
  expect((await audit()).combined.checked).toBe(1);
  const path = checkpointKey(f.generated);
  const stored = (await f.storage.readJson<ShadowCheckpoint>(path))!;
  expect(stored.refresh).toEqual({ startedAt: f.clock(), observedAt: f.clock(), seal: changed.seal });
  expect(JSON.stringify(stored)).not.toMatch(/members|destinationBinding|private-/);
  for (const refresh of [undefined, { ...stored.refresh!, seal: '0'.repeat(64) }]) {
    await f.storage.writeJson(path, { ...stored, refresh });
    expect((await audit()).combined.checked).toBe(0);
    expect((await observe()).threshold.status).toBe('unverified');
  }
});

it('withholds signed credit if the threshold refresh changes or ages out mid-evaluation', async () => {
  for (const fault of ['before', 'during', 'expired']) {
    const f = await fixture();
    await signFixture(f);
    let count = 0, at = f.clock();
    const latest = { ...f.latest, readEtag: async (name: string) => {
      if (name === 'threshold.json') {
        count++;
        if (fault === 'before' || (count === 2 && fault === 'during')) return 'replaced';
        if (count === 3) at += minute + 1;
      }
      return (await f.latest.readJsonWithEtag(name)).etag;
    } };
    const check = await observeNotificationGeneration({ ...f, latest, pins, clock: () => at });
    expect(check.threshold.status).toBe('unverified');
    const record = await f.storage.readJson<ShadowCheckpoint>(checkpointKey(f.generated));
    if (fault === 'before') {
      expect(record).toBeNull();
      expect((await observeNotificationGeneration({ ...f, pins })).timely).toBe(true);
    } else {
      expect(record?.state).toBe('claimed');
      expect((await observeNotificationGeneration({ ...f, pins })).threshold.status).toBe('unverified');
      await f.close();
      expect((await collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key, pins)).combined.checked).toBe(0);
    }
  }
});

it.each(['eligibility_expired', 'publication_changed'])('keeps %s visible without awarding weekly credit', async reason => {
  const f = await fixture(local(), 0, [], false, 1, true);
  await signFixture(f);
  let at = f.clock();
  const latest = { ...f.latest, readEtag: async (name: string) => {
    if (name === 'summary.json') {
      if (reason === 'publication_changed') return 'different';
      at += minute;
    }
    return (await f.latest.readJsonWithEtag(name)).etag;
  } };
  const observed = await observeNotificationGeneration({ ...f, latest, pins, clock: () => at });
  expect(observed).toMatchObject({ timely: false, threshold: { status: 'unverified' } });
  await f.close();
  const audit = await collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key, pins);
  expect(audit.threshold.issues.map(i => i.reason)).toContain(reason);
  expect(audit).toMatchObject({ published: 1, threshold: { checked: 0, timely: 0,
    totals: { eligible: 1, suppressed: 1, accepted: 0 }, wouldSend: 0 },
    combined: { checked: 0, timely: 0, timelyPercent: 0 } });
});

it('verifies a week of signed observations and rejects a receipt replayed across generations', async () => {
  const storage = local();
  const audit = () => collectCombinedCoverage(storage, catalog, start, 168, start + 168 * hour + 7 * minute, key, pins);
  const first = await fixture(storage);
  for (let i = 0; i < 336; i++) {
    const f = i ? await fixture(storage, i) : first;
    await signFixture(f);
    const observed = await observeNotificationGeneration({ ...f, pins });
    expect(observed.timely).toBe(true);
    if (!i) {
      expect(await observeNotificationGeneration({ ...f, pins, clock: () => f.generated + 12 * minute })).toEqual(observed);
    }
    await f.close();
    if (!(i % 2)) await recordPublicationHour(storage, catalog, Math.floor(f.slot / hour), () => f.closedAt);
  }
  const full = await audit();
  expect(full).toMatchObject({ captures: 336, published: 336, required: 336, unknown: 0, issues: [],
    threshold: { checked: 336, timelyPercent: 100, issues: [], totals: { accepted: 0, receipts: 0 } },
    today: { checked: 336, timelyPercent: 100 }, weekend: { checked: 336, timelyPercent: 100 },
    combined: { checked: 336, timelyPercent: 100 } });
  expect(JSON.stringify(full)).not.toMatch(/signature|audienceMac|private-member|private-registration/);
  await storage.writeJson(capturePath('witness', first.generated),
    await storage.readJson(capturePath('witness', first.generated + 30 * minute)));
  await expect(observeNotificationGeneration({ ...first, pins })).rejects.toThrow();
  expect(await audit()).toMatchObject({ captures: 335, published: 336, unknown: 1,
    issues: [{ generated: first.generated, reason: 'independent_capture_unverified' }],
    threshold: { checked: 335 }, combined: { checked: 335, timelyPercent: null } });
}, 30_000);

it('requires both receipts and the empty audience proof even when area delivery is disabled', async () => {
  const f = await fixture(local(), 0, [], false, 0);
  const observe = () => observeNotificationGeneration({ ...f, pins });
  const audit = () => collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key, pins);
  await expect(observe()).rejects.toThrow();
  expect(await f.storage.readJson(checkpointKey(f.generated))).toBeNull();
  await signFixture(f);
  expect(await observe()).toMatchObject({ timely: true, threshold: { evaluated: 0, wouldSend: 0 },
    today: { status: 'disabled' }, weekend: { status: 'disabled' } });
  await f.close();
  expect(await audit()).toMatchObject({ captures: 1, required: 0, unknown: 0, combined: { timelyPercent: 100 } });
  for (const path of [audiencePath(f.generated), areaProofKey(f.generated),
    capturePath('collector', f.generated), capturePath('witness', f.generated)]) {
    const original = await f.storage.readJson(path);
    await f.storage.deleteJson(path);
    await expect(observe()).rejects.toThrow();
    expect(await audit()).toMatchObject({ captures: 0, unknown: 1, threshold: { checked: 0 },
      combined: { checked: 0, timelyPercent: null } });
    await f.storage.writeJson(path, original);
  }
  // The edited time is still plausible, but the original signature no longer covers it.
  const path = capturePath('witness', f.generated);
  const receipt = await f.storage.readJson<ReturnType<typeof signCapture>>(path);
  await f.storage.writeJson(path, { ...receipt, signedAt: f.commit.published });
  await expect(observe()).rejects.toThrow('Unverified capture');
  expect(await audit()).toMatchObject({ captures: 0, unknown: 1, combined: { checked: 0, timelyPercent: null } });
});

it('never upgrades diagnostic checkpoints or transfers credit to a replacement pair of valid receipts', async () => {
  for (const signed of [false, true]) {
    const f = await fixture();
    if (signed) await signFixture(f);
    expect((await observeNotificationGeneration(signed ? { ...f, pins } : f)).timely).toBe(true);
    await f.close();
    const audit = () => collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key, pins);
    expect((await audit()).combined.checked).toBe(signed ? 1 : 0);
    // Even receipts dated before the original evaluation must match its checkpoint seals.
    await signFixture(f);
    expect(await observeNotificationGeneration({ ...f, pins })).toMatchObject({ timely: false,
      threshold: { status: 'unverified' }, today: { status: 'unverified' }, weekend: { status: 'unverified' } });
    expect(await audit()).toMatchObject({ captures: 1, threshold: { checked: 0 }, today: { checked: 0 },
      weekend: { checked: 0 }, combined: { checked: 0, timelyPercent: 0 } });
  }
});

it('checks all modes before closure, reuses the first timestamps and reports late work', async () => {
  const f = await fixture();
  const first = await observeNotificationGeneration(f);
  expect(first).toMatchObject({ timely: true, threshold: { status: 'timely', wouldSend: 1 },
    today: { status: 'timely', wouldSend: 1 }, weekend: { status: 'timely', wouldSend: 1 } });
  await f.latest.deleteJson('threshold.json');
  expect(await observeNotificationGeneration({ ...f, clock: () => f.generated + 12 * minute })).toEqual(first);
  expect(JSON.stringify(first)).not.toContain('private');
  expect(await f.storage.readJson(producerKey(f.slot))).toBeNull();
  const late = await fixture();
  await late.refresh([member], late.generated + 11 * minute);
  expect(await observeNotificationGeneration({ ...late, clock: () => late.generated + 11 * minute })).toMatchObject({
    timely: false, threshold: { status: 'late' }, today: { status: 'late' }, weekend: { status: 'late' },
  });
});

it('keeps threshold and Today evidence during a Weekend outage and only fills the missing check', async () => {
  const f = await fixture();
  await f.latest.deleteJson('weekend-summary.json');
  const partial = await observeNotificationGeneration(f);
  expect(partial).toMatchObject({ timely: false, threshold: { status: 'timely' }, today: { status: 'timely' },
    weekend: { status: 'unverified' } });
  await f.latest.writeJson('weekend-summary.json', f.weekend);
  await f.refresh([member], f.generated + 12 * minute);
  expect(await observeNotificationGeneration({ ...f, clock: () => f.generated + 12 * minute })).toMatchObject({
    timely: false, threshold: partial.threshold, today: partial.today, weekend: { status: 'late' },
  });
});

it('requires evidence even for disabled area delivery and keeps the independent threshold check', async () => {
  const f = await fixture(local(), 0, [], false);
  expect(await observeNotificationGeneration(f)).toMatchObject({ timely: true, today: { status: 'disabled' },
    weekend: { status: 'disabled' } });
  await f.storage.deleteJson(areaProofKey(f.generated));
  expect(await observeNotificationGeneration(f)).toMatchObject({ timely: false, threshold: { status: 'timely' },
    today: { status: 'unverified' }, weekend: { status: 'unverified' } });
});

it('suppresses a roster change between the preflight and hypothetical handoff', async () => {
  for (const field of ['attempt', 'decisionGeneration', 'updatedAt', 'lastEvaluatedAt', 'generationSentAt', 'lastState']) {
    const f = await fixture();
    const stamp = new Date(f.generated).toISOString();
    const patch = field === 'attempt' ? { attempt: { state: 'pending', generatedAt: stamp, reservedAt: stamp, recordedAt: null } }
      : { [field]: field === 'lastState' ? 'at_or_above_threshold' : stamp };
    let reads = 0;
    const latest = { ...f.latest, async readJson<T>(name: string) {
      if (name === 'threshold.json' && ++reads === 2) return [{ ...f.subscribers[0], ...patch }] as T;
      return f.latest.readJson<T>(name);
    } };
    const result = await observeNotificationGeneration({ ...f, latest });
    expect(reads).toBe(2);
    expect(result.threshold).toMatchObject({ evaluated: 1, suppressed: 1, wouldSend: 0 });
  }
});

it('binds prior attempts to the independent roster, replay and authenticated coverage', async () => {
  const f = await fixture();
  const stamp = new Date(f.generated).toISOString();
  const prior = { generatedAt: stamp, reservedAt: stamp, state: 'pending' as const, recordedAt: null };
  const roster = f.subscribers.map(row => ({ ...row, attempt: prior }));
  const path = 'rosters/threshold/' + f.generated + '.json';
  await f.producer.writeJson(path, roster);
  await f.latest.writeJson('threshold.json', roster);
  expect((await observeNotificationGeneration(f)).threshold.status).toBe('unverified');
  expect(await f.storage.readJson(checkpointKey(f.generated))).toBeNull();
  await f.storage.writeJson(audiencePath(f.generated), audienceProof(f.generated, roster, key));
  expect((await observeNotificationGeneration(f)).threshold).toMatchObject({ priorPending: 1, wouldSend: 0 });
  await f.close();
  const audit = () => collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key);
  const { threshold } = await audit();
  expect(threshold.prior).toEqual({ pending: 1, recovered: 0, blocked: 0 });
  expect(threshold.issues.map(i => i.reason)).toContain('prior_attempt_unknown');
  const checkpoint = await f.storage.readJson<ShadowCheckpoint>(checkpointKey(f.generated));
  await f.storage.writeJson(checkpointKey(f.generated), { ...checkpoint, priorPending: 0 });
  expect((await audit()).combined.checked).toBe(0);
  await f.storage.writeJson(checkpointKey(f.generated), checkpoint);
  const replaced = [{ ...roster[0], attempt: { ...prior, state: 'rejected' as const } }];
  await f.producer.writeJson(path, replaced);
  await f.storage.writeJson(audiencePath(f.generated), audienceProof(f.generated, replaced, key));
  expect((await observeNotificationGeneration(f)).threshold.status).toBe('unverified');
});

it('requires intact threshold evidence on replay and in the combined audit, even when area is disabled', async () => {
  for (const enabled of [true, false]) {
    const f = await fixture(local(), 0, [member], enabled);
    if (enabled) { await f.today(); await f.outlook(); }
    const late = f.commit.writeStarted + 10 * minute + 1;
    const observed = await observeNotificationGeneration({ ...f, clock: () => late });
    expect(observed.threshold).toMatchObject({ status: 'late', elapsedMs: 600001, wouldSend: 1 });
    await f.close();
    const audit = () => collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key);
    expect((await audit()).combined).toMatchObject({ checked: 1, timely: 0 });
    const path = checkpointKey(f.generated);
    const original = await f.storage.readJson<ShadowCheckpoint>(path);
    for (const edit of [{ checked: late - 1 }, { wouldSend: 0, suppressed: 1 }, { reasons: ['rate_limited'] },
      { seal: undefined }, { seal: '0'.repeat(64) }]) {
      await f.storage.writeJson(path, { ...original, ...edit });
      const result = await audit();
      expect(result.combined).toMatchObject({ checked: 0, timely: 0 });
      expect(result.threshold.issues.map(issue => issue.reason)).toContain('threshold_checkpoint_unverified');
      expect(result.threshold.wouldSend).toBeNull();
      expect(result.today.checked).toBe(enabled ? 1 : 0);
      expect(result.weekend.checked).toBe(enabled ? 1 : 0);
      await expect(observeNotificationGeneration({ ...f, clock: () => late })).resolves.toMatchObject({
        timely: false, threshold: { status: 'unverified' },
      });
      expect(await f.storage.readJson(path)).toEqual(JSON.parse(JSON.stringify({ ...original, ...edit })));
    }
    await f.storage.writeJson(path, original);
    expect(await observeNotificationGeneration({ ...f, clock: () => late + minute })).toEqual(observed);
  }
});

it('refuses a missing current roster before claiming and suppresses replaced registrations', async () => {
  const f = await fixture();
  await f.latest.deleteJson('threshold.json');
  expect(await observeNotificationGeneration(f)).toMatchObject({ timely: false,
    threshold: { status: 'unverified' }, today: { status: 'timely' }, weekend: { status: 'timely' } });
  await f.latest.writeJson('threshold.json', [{ ...f.subscribers[0], registration: 'renewed' }]);
  expect(await observeNotificationGeneration(f)).toMatchObject({ timely: true, threshold: { wouldSend: 0 } });
});

it('refuses a substituted roster and a missing acknowledgement without emitting member data', async () => {
  const f = await fixture();
  await f.producer.writeJson('rosters/area/' + f.generated + '.json', [{ ...member, id: 'replacement' }]);
  await f.producer.writeJson('rosters/threshold/' + f.generated + '.json', []);
  const result = await observeNotificationGeneration(f);
  expect(result).toMatchObject({ timely: false, threshold: { status: 'unverified' },
    today: { status: 'unverified' }, weekend: { status: 'unverified' } });
  expect(JSON.stringify(result)).not.toContain('replacement');
  await f.producer.deleteJson(producerKey(f.slot));
  await expect(observeNotificationGeneration(f)).rejects.toThrow();
});

it('reports the first completion at the ten-minute boundary even across competing retries', async () => {
  const f = await fixture();
  const clock = () => f.commit.writeStarted + 10 * minute;
  await f.refresh([member], clock());
  const [a, b] = await Promise.all([observeNotificationGeneration({ ...f, clock }), observeNotificationGeneration({ ...f, clock })]);
  expect(a).toEqual(b);
  expect(a).toMatchObject({ timely: true, threshold: { elapsedMs: 600_000 } });
  const late = await fixture();
  await late.refresh([member], clock());
  expect(await observeNotificationGeneration({ ...late, clock: () => clock() + 1 })).toMatchObject({
    timely: false, threshold: { status: 'late' }, today: { status: 'late' }, weekend: { status: 'late' },
  });
});

it('rejects shared stores and nonlocal storage before reading subscriptions', async () => {
  const f = await fixture();
  await expect(observeNotificationGeneration({ ...f, producer: f.storage })).rejects.toThrow();
  await expect(observeNotificationGeneration({ ...f, latest: { ...f.latest, kind: 'blob' } })).rejects.toThrow();
});

it('withholds credit if the summary changes during evaluation', async () => {
  const f = await fixture();
  let calls = 0;
  const clock = () => {
    if (++calls === 2) void f.latest.writeJson('summary.json', { changed: true });
    return f.clock();
  };
  await expect(observeOpenArea({ ...f, clock })).rejects.toThrow('Changed or expired');
  expect(await f.storage.readJson(areaCheckpointKey(f.generated, 'today'))).toBeNull();
});

it('requires all three checks on 336 confirmed publications and catches four Weekend omissions', async () => {
  const storage = local();
  const end = start + 168 * hour + 7 * minute;
  const audit = () => collectCombinedCoverage(storage, catalog, start, 168, end, key);
  for (let i = 0; i < 336; i++) {
    const f = await fixture(storage, i);
    const { threshold, today, weekend, timely } = await observeNotificationGeneration(f);
    expect(timely).toBe(true);
    expect(threshold.status).toBe('timely');
    if (i === 0) {
      expect(today).toMatchObject({ inWindow: 1, wouldSend: 1 });
      expect(weekend).toMatchObject({ inWindow: 1, wouldSend: 1 });
    }
    await f.close();
    if (!(i % 2)) await recordPublicationHour(storage, catalog, Math.floor(f.slot / hour), () => f.closedAt);
  }
  // The last :37 slot remains unverified even one millisecond before :07.
  const early = await collectCombinedCoverage(storage, catalog, start, 168, end - 1, key);
  expect(early).toMatchObject({ published: null, combined: { timelyPercent: null } });
  expect(early.threshold.issues).toContainEqual({ slot: end - 30 * minute, reason: 'producer_inventory_unknown' });
  const full = await audit();
  expect(full).toMatchObject({ published: 336, required: 336, unknown: 0, issues: [],
    threshold: { timelyPercent: 100, historyHours: 168, totals: { accepted: 0, receipts: 0 }, issues: [] },
    today: { checked: 336, timelyPercent: 100 }, weekend: { checked: 336, timelyPercent: 100 },
    combined: { checked: 336, timelyPercent: 100 } });
  expect(JSON.stringify(full)).not.toMatch(/private-member|private-registration|44\.003|roster|seal/);
  // Four plausible but altered completion times alone must miss the 99% target.
  const originals = new Map<string, ShadowCheckpoint>();
  for (const row of full.threshold.rows.slice(0, 4)) {
    const path = checkpointKey(row.generated);
    const value = (await storage.readJson<ShadowCheckpoint>(path))!;
    originals.set(path, value);
    await storage.writeJson(path, { ...value, checked: value.checked! + 1 });
  }
  const changed = await audit();
  expect(changed.threshold.issues.filter(i => i.reason === 'threshold_checkpoint_unverified')).toHaveLength(4);
  expect(changed).toMatchObject({ published: 336, today: { timely: 336 }, weekend: { timely: 336 },
    combined: { timely: 332, checked: 332, timelyPercent: 332 * 100 / 336 } });
  for (const [path, original] of originals) await storage.writeJson(path, original);
  for (const row of full.threshold.rows.slice(0, 4)) await storage.deleteJson(areaCheckpointKey(row.generated, 'weekend'));
  const gaps = await audit();
  expect(gaps).toMatchObject({ published: 336, threshold: { timelyPercent: 100 }, today: { timelyPercent: 100 },
    weekend: { checked: 332 }, combined: { timely: 332, timelyPercent: 332 * 100 / 336 } });
  expect(gaps.combined.timelyPercent).toBeLessThan(99);
  expect(gaps.issues.map(i => i.reason)).toEqual(Array(4).fill('weekend_unverified'));
}, 30_000);

it('binds the active population, prior state and effective configuration on admission and replay', async () => {
  const f = await fixture();
  for (const change of [{ id: 'replacement' }, { registration: 'new' }, { todayEnabled: false }, { latitude: 45 },
    { routeHistory: [{ slug: 'sample', at: f.generated }] }]) {
    await expect(observeOpenArea({ ...f, active: [{ ...member, ...change }] })).rejects.toThrow('roster');
  }
  expect(() => areaProof(f.commit, true, [member, member], f.weekend, key)).toThrow('roster');
  expect(() => areaProof(f.commit, undefined as never, [], null, key)).toThrow('configuration');
  const [first, second] = await Promise.all([f.today(), f.today()]);
  expect(first).toEqual(second);
  const replaced = [{ ...member, id: 'new' }];
  await f.storage.writeJson(areaProofKey(f.generated), areaProof(f.commit, true, replaced, f.weekend, key));
  await expect(observeOpenArea({ ...f, active: replaced })).rejects.toThrow('replay');
  await f.storage.writeJson(areaProofKey(f.generated), { ...areaProof(f.commit, false, [], null, key), enabled: true });
  await expect(observeOpenArea({ ...f, active: [] })).rejects.toThrow('configuration');
});

it('separates a signed disabled setting from missing evidence and a verified empty active roster', async () => {
  const f = await fixture(local(), 0, [], false);
  const audit = () => collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key);
  await f.route();
  await expect(f.today()).rejects.toThrow('configuration');
  expect((await audit()).published).toBeNull();
  await f.close();
  expect(await audit()).toMatchObject({ required: 0, unknown: 0, combined: { timelyPercent: 100 } });
  await f.storage.deleteJson(areaProofKey(f.generated));
  expect(await audit()).toMatchObject({ published: 1, unknown: 1, combined: { timelyPercent: null } });
  await f.storage.writeJson(areaProofKey(f.generated), areaProof(f.commit, true, [], f.weekend, key));
  expect(await audit()).toMatchObject({ required: 1, combined: { timelyPercent: 0 } });
  await f.today();
  await f.outlook();
  expect(await audit()).toMatchObject({ today: { evaluated: 0, checked: 1 }, combined: { timelyPercent: 100 } });
});

it('rejects a changed forecast, generation drift and a mutable head without dropping Today', async () => {
  const f = await fixture();
  const row = f.weekend.rivers[0];
  for (const value of [null, { ...f.weekend, generatedAt: new Date(start).toISOString() },
    { ...f.weekend, rivers: [{ ...row, weekend: { ...row.weekend, score: 86 } }] }]) {
    await f.latest.writeJson('weekend-summary.json', value);
    await expect(f.outlook()).rejects.toThrow('board');
  }
  await expect(f.today()).resolves.toMatchObject({ wouldSend: 1 });
  await f.latest.writeJson('weekend-summary.json', f.weekend);
  await expect(observeOpenArea({ ...f, mode: 'weekend', latest: { ...f.latest, readEtag: async () => 'changed' } }))
    .rejects.toThrow('Changed');
  expect(await f.storage.readJson(areaCheckpointKey(f.generated, 'weekend'))).toBeNull();
  await f.outlook();
  await f.route();
  await f.close();
  await f.storage.deleteJson(areaArchiveKey(f.generated));
  await expect(f.outlook()).rejects.toThrow('archive');
  const report = await collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key);
  expect(report).toMatchObject({ today: { checked: 1 }, weekend: { checked: 0 }, combined: { timely: 0 } });
  expect(report.issues[0].reason).toBe('weekend_archive_unverified');
});

it('checks recent push, prior attempts, travel, local windows and same-generation rejections', async () => {
  const active = [
    { ...member, routeHistory: [{ slug: 'sample', at: start }] },
    { ...member, id: 'far', latitude: 28 },
    { ...member, id: 'off', todayEnabled: false, weekendEnabled: false },
    { ...member, id: 'pending', todayAttempt: { state: 'pending' as const, window: '2026-12-10', generatedAt: new Date(start).toISOString() } },
    { ...member, id: 'rejected', weekendAttempt: { state: 'rejected' as const, window: '2026-12-12',
      generatedAt: new Date(start + 7 * minute + 100).toISOString() } },
  ];
  const f = await fixture(local(), 0, active);
  expect(await f.today()).toMatchObject({ evaluated: 5, inWindow: 4, suppressed: 3, wouldSend: 1 });
  expect(await f.outlook()).toMatchObject({ evaluated: 5, inWindow: 4, suppressed: 2, wouldSend: 2 });
});

it('rejects a pending publication and credits the slower mode from write start, never from acknowledgment', async () => {
  const f = await fixture();
  const producer = local();
  await producer.writeJson(producerKey(f.slot), { slot: f.slot, pending: [f.commit], commits: [] });
  await expect(observeOpenArea({ ...f, producer })).rejects.toThrow('Unconfirmed');
  await f.route();
  await f.today();
  const late = f.commit.writeStarted + 10 * minute + 1;
  await f.refresh([member], late);
  await observeOpenArea({ ...f, mode: 'weekend', clock: () => late });
  await f.close();
  const audit = () => collectCombinedCoverage(f.storage, catalog, start, 1, f.closedAt, key);
  expect(await audit()).toMatchObject({ today: { timely: 1 }, weekend: { checked: 1, timely: 0 },
    combined: { checked: 1, timely: 0 } });
  const path = areaCheckpointKey(f.generated, 'weekend');
  await f.storage.writeJson(path, await f.storage.readJson(areaCheckpointKey(f.generated, 'today')));
  expect((await audit()).combined.checked).toBe(0);
});
