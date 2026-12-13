// Offline only. There is no sender, subscription writer or provider configuration.
import { currentCallBlocker } from './alert-policy';
import { verifyCapture, type CaptureBinding, type CapturePins } from './notification-capture';
import { createHash, createHmac } from 'node:crypto';
import { readAreaAlertBoards, type Catalog, type LocalReader } from './alert-publication';
import { producerKey, validProducerSlot, type ProducerCommit, type ProducerSlot } from './alert-producer-inventory';
import { confirmedOpenCommit } from './snapshot-publication';
import { collectAlertCoverage } from './alert-coverage';
import { withJsonStorageLock, type JsonStorage } from './blob-storage';
import { areaWindow, blockedAttempt, eligibleTodayRoutes, eligibleWeekendRoutes, fresh, providerExpiration,
  recentRouteCutoff } from './area-notification-rules';
import type { AreaAttempt, AreaNotificationSubscription } from './area-notifications';

const modes = ['today', 'weekend'] as const;
type Mode = typeof modes[number];
type Attempt = Omit<AreaAttempt, 'key'>;

// An independent private export supplies the latest push or pending reservation
// per active threshold route for this destination. Never export the destination.
export type AreaMember = Pick<AreaNotificationSubscription, 'id' | 'registration' | 'timeZone' | 'latitude' |
  'longitude' | 'maxTravelMinutes' | 'isActive' | 'todayEnabled' | 'weekendEnabled' | 'lastTodaySentAt' |
  'lastWeekendKey'> & { hasDestination: boolean; todayAttempt?: Attempt; weekendAttempt?: Attempt;
    bindings?: Record<Mode, string>; routeHistory: { slug: string; at: number }[] };

export const areaProofKey = (generated: number) => 'area/source/' + generated + '.json';
export const areaCheckpointKey = (generated: number, mode: Mode) => 'area/' + mode + '/' + generated + '.json';
export const areaArchiveKey = (generated: number) => 'area/boards/' + generated + '.json';
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const text = (s: string) => typeof s === 'string' && !!s.trim();

function sign(key: Uint8Array, domain: string, payload: unknown) {
  if (!(key instanceof Uint8Array) || key.length !== 32) throw new Error('Invalid private evidence key');
  return createHmac('sha256', key).update(JSON.stringify(['area-v1', domain, payload])).digest('hex');
}

function rosterMac(generated: number, roster: AreaMember[], key: Uint8Array) {
  const seen = new Set<string>();
  const attempt = (row?: Attempt) => {
    if (row === undefined) return null;
    if (!row || !text(row.window) || !text(row.generatedAt) || !Number.isFinite(Date.parse(row.generatedAt)) ||
        !['pending', 'recorded', 'rejected'].includes(row.state)) throw new Error('Invalid attempt');
    return [row.window, row.generatedAt, row.state];
  };
  const members = roster.map(r => {
    if (!r || !text(r.id) || seen.has(r.id) || r.isActive !== true || !text(r.timeZone) ||
        (r.registration !== undefined && !text(r.registration)) ||
        !Number.isFinite(r.latitude) || Math.abs(r.latitude) > 90 || !Number.isFinite(r.longitude) ||
        Math.abs(r.longitude) > 180 || !Number.isFinite(r.maxTravelMinutes) || r.maxTravelMinutes <= 0 ||
        ![r.hasDestination, r.todayEnabled, r.weekendEnabled].every(v => typeof v === 'boolean') ||
        (r.lastWeekendKey !== null && !text(r.lastWeekendKey)) || !Array.isArray(r.routeHistory) ||
        (r.lastTodaySentAt !== null && (!text(r.lastTodaySentAt) || !Number.isFinite(Date.parse(r.lastTodaySentAt))))) {
      throw new Error('Invalid active area roster');
    }
    if (r.bindings !== undefined && !modes.every(m => typeof r.bindings?.[m] === 'string' &&
        /^[a-f0-9]{64}$/.test(r.bindings[m]))) throw Error('Invalid area bindings');
    seen.add(r.id);
    const history = r.routeHistory.map(h => {
      if (!h || !text(h.slug) || !count(h.at)) throw new Error('Invalid route history');
      return [h.slug, h.at] as const;
    }).sort(([a, x], [b, y]) => a === b ? x - y : a < b ? -1 : 1);
    return [r.id, r.registration ?? null, r.hasDestination, r.todayEnabled, r.weekendEnabled, r.timeZone,
      r.latitude, r.longitude, r.maxTravelMinutes, r.lastTodaySentAt, r.lastWeekendKey, attempt(r.todayAttempt),
      attempt(r.weekendAttempt), history,
      ...(r.bindings ? [r.bindings.today, r.bindings.weekend] : [])] as const;
  }).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return sign(key, 'members', [generated, members]);
}

type Source = { enabled: boolean; recipients: number; roster: string; weekendHash: string | null };
type Proof = Source & { seal: string };
function sourceSeal(commit: ProducerCommit, source: Source, key: Uint8Array) {
  return sign(key, 'source', [commit.generated, commit.writeStarted, commit.published, commit.summaryHash,
    source.enabled, source.recipients, source.roster, source.weekendHash]);
}

// Run at the independent export boundary. Require the effective setting even for
// a zero roster. Do not infer an opt-out from an absent worker or empty results.
export function areaProof(commit: ProducerCommit, enabled: boolean, active: AreaMember[], weekend: unknown,
  key: Uint8Array): Proof {
  if (typeof enabled !== 'boolean' || commit.writeStarted === undefined || !Array.isArray(active)) {
    throw new Error('Missing area configuration');
  }
  const source = { enabled, recipients: active.length, roster: rosterMac(commit.generated, active, key),
    weekendHash: weekend == null ? null : digest(weekend) };
  return { ...source, seal: sourceSeal(commit, source, key) };
}

export async function readProof(reader: LocalReader, commit: ProducerCommit, key: Uint8Array) {
  const proof = await reader.readJson<Proof>(areaProofKey(commit.generated)).catch(() => null);
  if (!proof || typeof proof.enabled !== 'boolean' || commit.writeStarted === undefined ||
      !count(proof.recipients) || proof.seal !== sourceSeal(commit, proof, key)) return null;
  return proof;
}

// A missing or unverifiable setting must never be interpreted as disabled.
export async function verifiedAreaEnabled(reader: LocalReader, commit: ProducerCommit, key: Uint8Array) {
  const proof = await readProof(reader, commit, key);
  if (!proof) throw new Error('Unverified area configuration');
  return proof.enabled;
}

type Refresh = { generated: number; startedAt: number; observedAt: number; enabled: boolean; members: AreaMember[] };
type RefreshProof = Pick<Refresh, 'startedAt' | 'observedAt'> & { seal: string };
const maxRefreshAge = 60_000;

// Fresh private data may veto an existing decision only. It never determines
// the original population, board, window or eligible route set.
export function areaRefresh(data: Refresh, key: Uint8Array) {
  const { generated, startedAt, observedAt, enabled, members } = data;
  if (![generated, startedAt, observedAt].every(count) || startedAt < generated || observedAt < startedAt ||
      observedAt - startedAt > maxRefreshAge || typeof enabled !== 'boolean' || !Array.isArray(members)) {
    throw Error('Invalid area refresh');
  }
  const roster = rosterMac(generated, members, key);
  if (members.some(m => !m.bindings || m.routeHistory.some(h => h.at > observedAt) ||
      [m.todayAttempt?.generatedAt, m.weekendAttempt?.generatedAt, m.lastTodaySentAt].some(t => t && Date.parse(t) > observedAt))) {
    throw Error('Invalid refreshed member');
  }
  const seal = sign(key, 'refresh', [generated, startedAt, observedAt, enabled, roster]);
  return { generated, startedAt, observedAt, enabled, members, seal };
}

function matchesDecision(a: AreaMember, b: AreaMember, mode: Mode) {
  const weekend = mode === 'weekend';
  const left = weekend ? a.weekendAttempt : a.todayAttempt;
  const right = weekend ? b.weekendAttempt : b.todayAttempt;
  return a.registration === b.registration && a.bindings?.[mode] === b.bindings?.[mode] &&
    a.hasDestination === b.hasDestination && a.timeZone === b.timeZone && a.latitude === b.latitude &&
    a.longitude === b.longitude && a.maxTravelMinutes === b.maxTravelMinutes &&
    left?.window === right?.window && left?.state === right?.state && left?.generatedAt === right?.generatedAt &&
    (weekend ? a.weekendEnabled === b.weekendEnabled && a.lastWeekendKey === b.lastWeekendKey
      : a.todayEnabled === b.todayEnabled && a.lastTodaySentAt === b.lastTodaySentAt);
}

type Totals = { evaluated: number; inWindow: number; suppressed: number; wouldSend: number };
type Checkpoint = Totals & { checked: number; seal: string; refresh?: RefreshProof };
function checkpointSeal(key: Uint8Array, proof: Proof, mode: Mode, data: Omit<Checkpoint, 'seal'>, capture?: CaptureBinding) {
  return sign(key, 'checkpoint', [proof.seal, mode, data.checked, data.evaluated, data.inWindow,
    data.suppressed, data.wouldSend, ...(capture ? [capture.digest] : []),
    ...(data.refresh ? [data.refresh.startedAt, data.refresh.observedAt, data.refresh.seal] : [])]);
}

function decision({ checked, evaluated, inWindow, suppressed, wouldSend }: Checkpoint) {
  return { checked, evaluated, inWindow, suppressed, wouldSend };
}

function evaluate(boards: Awaited<ReturnType<typeof readAreaAlertBoards>>, weekend: boolean, active: AreaMember[], at: Date) {
  const { generatedAt } = boards;
  const candidates: { subscription: AreaMember; windowKey: string;
    today: ReturnType<typeof eligibleTodayRoutes>; outlook: ReturnType<typeof eligibleWeekendRoutes> }[] = [];
  const stats = { evaluated: active.length, inWindow: 0, suppressed: 0, wouldSend: 0 };
  for (const subscription of active) {
    const windowKey = areaWindow(subscription, weekend, at, subscription.hasDestination);
    if (!windowKey) continue;
    stats.inWindow++;
    const attempt = weekend ? subscription.weekendAttempt : subscription.todayAttempt;
    if (blockedAttempt(attempt, windowKey, generatedAt)) { stats.suppressed++; continue; }
    const today = weekend ? [] : eligibleTodayRoutes(boards.today, subscription, at);
    const outlook = weekend ? eligibleWeekendRoutes(boards.weekend ?? [], subscription, windowKey, at) : [];
    const routes = weekend ? outlook : today;
    const recent = !weekend && subscription.routeHistory.some(h => h.at >= recentRouteCutoff(at) &&
      routes.some(row => row.river.slug === h.slug));
    if (!routes.length || recent ||
        !(providerExpiration({ subscription, weekend }, at, generatedAt, routes) * 1000 > at.getTime())) {
      stats.suppressed++;
    } else candidates.push({ subscription, windowKey, today, outlook });
  }
  return { stats, candidates };
}

interface Observation {
  capture?: CaptureBinding;
  producer: LocalReader;
  latest: Pick<JsonStorage, 'kind' | 'readJsonWithEtag' | 'readEtag'>;
  storage: JsonStorage;
  catalog: Catalog;
  slot: number;
  generated: number;
  mode: Mode;
  active: AreaMember[];
  key: Uint8Array;
  clock: () => number;
}

function validCheck(check: Checkpoint | null, proof: Proof, mode: Mode, key: Uint8Array, commit: ProducerCommit, now: number,
  capture?: CaptureBinding) {
  return !!check && (!capture || (check.checked >= capture.ready && proof.seal === capture.areaSeal)) && count(check.checked) && check.checked >= commit.published && check.checked <= now &&
    (!check.wouldSend || !!check.refresh) &&
    check.evaluated === proof.recipients && check.seal === checkpointSeal(key, proof, mode, check, capture);
}

// Run separately for each mode. A missing outlook must not block Today's check.
// Counts are point-in-time decisions, never simulated sends carried into cooldown.
export async function observeOpenArea(args: Observation) {
  const { producer, latest, storage, catalog, slot, generated, mode, clock } = args;
  if ([storage, producer, latest].some(s => s.kind !== 'local') || producer === storage ||
      !modes.includes(mode) || !count(slot) || slot % 1_800_000 !== 420_000 || !count(generated) ||
      generated < slot || !Array.isArray(args.active)) throw new Error('Invalid local area observation');
  const active = structuredClone(args.active);
  const key = new Uint8Array(args.key);
  const roster = rosterMac(generated, active, key);
  const weekend = mode === 'weekend';
  const path = areaCheckpointKey(generated, mode);
  return withJsonStorageLock(path, async () => {
    const received = clock();
    const commit = confirmedOpenCommit(await producer.readJson(producerKey(slot)), slot, generated, received);
    const proof = await readProof(storage, commit, key);
    if (!proof?.enabled || proof.recipients !== active.length || proof.roster !== roster ||
        (args.capture && (received < args.capture.ready || proof.seal !== args.capture.areaSeal))) {
      throw new Error('Unverified area configuration or roster');
    }
    const prior = await storage.readJson<Checkpoint>(path);
    if (prior) {
      if (!validCheck(prior, proof, mode, key, commit, received, args.capture)) throw new Error('Conflicting area replay');
      if (weekend) {
        const archived = await storage.readJson(areaArchiveKey(generated));
        if (!archived || digest(archived) !== proof.weekendHash) throw new Error('Conflicting area archive');
      }
      return decision(prior);
    }
    let summary: unknown, outlook: unknown;
    const boards = await readAreaAlertBoards({
      async readJsonWithEtag<T>(name: string) {
        const result = await latest.readJsonWithEtag<T>(name);
        if (name === 'summary.json') summary = result.value;
        else outlook = result.value;
        return result;
      },
      readEtag: name => latest.readEtag ? latest.readEtag(name) : latest.readJsonWithEtag(name).then(row => row.etag),
    }, 'summary.json', 'weekend-summary.json', catalog, weekend);
    if (boards.generatedAt !== new Date(generated).toISOString() || digest(summary) !== commit.summaryHash ||
        (weekend && (!boards.weekend || digest(outlook) !== proof.weekendHash))) throw new Error('Unverified area board');
    if (weekend) {
      const archive = areaArchiveKey(generated);
      const previous = await storage.readJson(archive);
      if (previous === null) await storage.writeJson(archive, outlook, { ifNoneMatch: '*' });
      else if (digest(previous) !== proof.weekendHash) throw new Error('Conflicting area archive');
    }
    const started = clock();
    const { stats, candidates } = evaluate(boards, weekend, active, new Date(started));
    if (!await boards.current(weekend)) throw new Error('Changed or expired area publication');
    let refresh: RefreshProof | undefined;
    const current = new Map<string, AreaMember>();
    if (candidates.length) {
      const { value, etag } = await latest.readJsonWithEtag<Refresh & { seal: string }>('area.json');
      if (!value || !etag || value.generated !== generated || value.startedAt < (args.capture?.ready ?? commit.published) ||
          areaRefresh(value, key).seal !== value.seal || candidates.some(c => !c.subscription.bindings)) {
        throw Error('Unverified area refresh');
      }
      if (value.enabled) for (const member of value.members) current.set(member.id, member);
      refresh = { startedAt: value.startedAt, observedAt: value.observedAt, seal: value.seal };
      // Close the interval across the roster read and refuse mixed versions.
      if (!await boards.current(weekend) || etag !== (latest.readEtag ? await latest.readEtag('area.json')
        : (await latest.readJsonWithEtag('area.json')).etag)) throw Error('Changed area inputs');
    }
    const rechecking = clock();
    const at = new Date(rechecking);
    if (!count(started) || started < received || !count(rechecking) || rechecking < started ||
        (refresh && refresh.observedAt > rechecking)) throw new Error('Changed or expired area publication');
    const deadlines: number[] = [];
    for (const { subscription, windowKey, today, outlook } of candidates) {
      const latestMember = current.get(subscription.id);
      const expires = providerExpiration({ subscription, weekend }, at, boards.generatedAt, weekend ? outlook : today) * 1000;
      if (!latestMember || !matchesDecision(subscription, latestMember, mode) ||
          areaWindow(latestMember, weekend, at, latestMember.hasDestination) !== windowKey ||
          today.some(row => currentCallBlocker(row, 'good', at)) ||
          !(expires > rechecking) ||
          (!weekend && latestMember.routeHistory.some(h => h.at >= recentRouteCutoff(at) &&
            today.some(row => row.river.slug === h.slug)))) stats.suppressed++;
      else deadlines.push(expires);
    }
    // Account for processing time too. Do not credit a window or winter
    // deadline that elapsed while the remaining recipients were checked.
    const checked = clock();
    if (!count(checked) || checked < rechecking || !fresh(boards.generatedAt, new Date(checked)) ||
        (refresh && checked - refresh.startedAt > maxRefreshAge)) throw new Error('Changed or expired area publication');
    stats.wouldSend = deadlines.filter(end => end > checked).length;
    stats.suppressed += deadlines.length - stats.wouldSend;
    const data = { ...stats, checked, refresh };
    const record = { ...data, seal: checkpointSeal(key, proof, mode, data, args.capture) };
    await storage.writeJson(path, record, { ifNoneMatch: '*' });
    return decision(record);
  });
}

const deadline = 10 * 60_000;
const metric = () => ({ checked: 0, timely: 0 });
const areaMetric = () => ({ ...metric(), evaluated: 0, inWindow: 0, suppressed: 0, wouldSend: 0 });

// One vote per confirmed generation, never average the three percentages. Every
// enabled generation requires both mode checks, including a verified no-op.
export async function collectCombinedCoverage(reader: LocalReader, catalog: Catalog, start: number, hours: number,
  now: number, key: Uint8Array, pins?: CapturePins) {
  // Verify both modes against the same producer record used by threshold.
  const sources = new Map<number, { commit: ProducerCommit; proof: Proof; capture: CaptureBinding }>();
  async function authenticate(slot: number, commit: ProducerCommit) {
    const proof = await readProof(reader, commit, key);
    if (!pins || !proof) return null;
    const capture = await verifyCapture(reader, slot, commit, proof.seal, pins, now).catch(() => null);
    if (capture) sources.set(commit.generated, { commit, proof, capture });
    return capture;
  }
  const threshold = await collectAlertCoverage(reader, catalog, start, hours, now, key, pins ? authenticate : undefined);
  const area = { today: areaMetric(), weekend: areaMetric() };
  const combined = metric();
  let required = 0, unknown = 0;
  const issues: { generated: number; reason: string }[] = [];
  for (const { slot, generated, evaluationMs } of threshold.rows) {
    const source = sources.get(generated);
    if (pins && !source) {
      issues.push({ generated, reason: 'independent_capture_unverified' });
      unknown++;
      continue;
    }
    const inventory = source ? null : await reader.readJson<ProducerSlot>(producerKey(slot)).catch(() => null);
    const commit = source?.commit ?? (validProducerSlot(inventory, slot, now) && inventory.commits.find(c => c.generated === generated));
    const proof = source?.proof ?? (commit && await readProof(reader, commit, key));
    if (!commit || commit.writeStarted === undefined || !proof) {
      issues.push({ generated, reason: 'area_source_unverified' });
      unknown++;
      continue;
    }
    let duration = evaluationMs;
    if (proof.enabled) {
      required++;
      for (const mode of modes) {
        const record = await reader.readJson<Checkpoint>(areaCheckpointKey(generated, mode)).catch(() => null);
        if (!record || !validCheck(record, proof, mode, key, commit, now, source?.capture)) {
          issues.push({ generated, reason: mode + '_unverified' });
          duration = null;
          continue;
        }
        if (mode === 'weekend') {
          const archived = await reader.readJson(areaArchiveKey(generated)).catch(() => null);
          if (!archived || digest(archived) !== proof.weekendHash) {
            issues.push({ generated, reason: 'weekend_archive_unverified' });
            duration = null;
            continue;
          }
        }
        const ms = record.checked - commit.writeStarted;
        const counts = area[mode];
        counts.checked++;
        if (ms <= deadline) counts.timely++;
        else issues.push({ generated, reason: mode + '_late' });
        counts.evaluated += record.evaluated;
        counts.inWindow += record.inWindow;
        counts.wouldSend += record.wouldSend;
        counts.suppressed += record.suppressed;
        if (duration !== null) duration = Math.max(duration, ms);
      }
    }
    if (duration !== null) {
      combined.checked++;
      if (duration <= deadline) combined.timely++;
    }
  }
  const rates = <T extends ReturnType<typeof metric>>(counts: T, total: number | null) => ({
    ...counts, timelyPercent: unknown || !threshold.published || !total ? null : counts.timely * 100 / total,
  });
  return { captures: pins ? sources.size : null, threshold, published: threshold.published, required, unknown, issues,
    today: rates(area.today, required), weekend: rates(area.weekend, required), combined: rates(combined, threshold.published) };
}
