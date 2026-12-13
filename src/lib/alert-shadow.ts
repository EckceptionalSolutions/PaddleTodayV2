import { mutateJson, type JsonStorage } from './blob-storage';
import { evaluateAlertSnapshot } from './alert-evaluator';
import { thresholdPushExpiration } from './alert-policy';
import { riverAlertDeliveryKey } from './alert-delivery';
import type { CaptureBinding } from './notification-capture';
import { createHash, createHmac } from 'node:crypto';
import type { ProducerCommit } from './alert-producer-inventory';
import { audienceProof, snapshotAudience, validThresholdRefreshProof, type ThresholdRefreshProof, type ShadowSubscriber } from './alert-audience';
import type { RiverDetailSnapshot } from './river-snapshots';
export type { ShadowSubscriber } from './alert-audience';

// Offline proposal. No transport, credentials, or production storage factory.
// The published generation and detail must be immutable and share a timestamp.
export type ShadowOutcome = 'dry-run' | 'receipt' | 'pending' | 'configuration' | '429' | 'crash-after-acceptance';
type Decision = ReturnType<typeof evaluateAlertSnapshot>;
type State = Pick<ShadowSubscriber, 'lastState' | 'belowSince' | 'lastTriggeredAt'> & {
  generation: number;
  uncertain?: string;
};
export type ThresholdRecheck = { proof: ThresholdRefreshProof; unchanged: () => Promise<boolean> };
export interface ShadowCheckpoint {
  refresh?: ThresholdRefreshProof;
  seal?: string;
  audienceMac?: string;
  manifest?: string;
  published: number;
  checked?: number;
  state: 'claimed' | 'checked' | 'expired' | 'superseded';
  evaluated: number;
  eligible: number;
  wouldSend?: number;
  catalogHeld?: number;
  priorPending?: number;
  priorRecovered?: number;
  priorBlocked?: number;
  accepted: number;
  receipts: number;
  unresolved: number;
  failed: number;
  suppressed: number;
  reasons: string[];
}
// Sign at the evaluation boundary, never when exporting or replaying evidence.
// The producer can supply its independent recipient count later, at closure.
// The observed count and exact membership are already bound here.
type Publication = { slot: number; commit: ProducerCommit; capture?: CaptureBinding };
function checkpointSeal(record: ShadowCheckpoint, { slot, commit, capture }: Publication, key: Uint8Array) {
  return createHmac('sha256', key).update(JSON.stringify([
    'threshold-checkpoint-v2', slot, commit.generated, commit.manualStartedAt, commit.writeStarted,
    commit.published, commit.summaryHash, commit.detailManifest, record.published, record.manifest,
    record.audienceMac, record.state, record.checked, record.evaluated, record.eligible,
    record.wouldSend, record.suppressed, record.accepted, record.receipts, record.unresolved,
    record.failed, record.reasons, record.priorPending, record.priorRecovered, record.priorBlocked,
    ...(record.catalogHeld !== undefined ? ['catalogHeld', record.catalogHeld] : []),
    ...(capture ? [capture.digest] : []),
    ...(record.refresh ? [record.refresh.startedAt, record.refresh.observedAt, record.refresh.seal] : []),
  ])).digest('hex');
}

export function verifiedThresholdCheckpoint(record: ShadowCheckpoint, publication: Publication, key: Uint8Array) {
  return key.byteLength === 32 && record.state === 'checked' && record.published === publication.commit.generated &&
    (!publication.capture || (record.audienceMac === publication.capture.audienceMac &&
      record.checked !== undefined && record.checked >= publication.capture.ready &&
      (record.evaluated === 0 || validThresholdRefreshProof(record.refresh, publication.capture.ready, record.checked)))) &&
    typeof record.seal === 'string' && record.seal === checkpointSeal(record, publication, key);
}

export const checkpointKey = (generation: number) => 'shadow/generations/' + generation + '.json';
const minute = 60000;
const empty = (published: number): ShadowCheckpoint => ({
  published, state: 'claimed', evaluated: 0, eligible: 0, accepted: 0,
  receipts: 0, unresolved: 0, failed: 0, suppressed: 0, reasons: [],
});

function later(a: string | null, b: string | null) {
  return !a || (b && Date.parse(b) > Date.parse(a)) ? b : a;
}

export function transition(previous: State, decision: Decision, generation: number): State {
  const state = { ...previous, generation, belowSince: null as string | null };
  if (decision.status === 'pending_rearm') state.belowSince = decision.belowSince;
  if (decision.status === 'reset_below') {
    state.lastState = 'below_threshold';
    state.uncertain = undefined;
  }
  if (decision.status === 'cooldown') state.lastState = 'at_or_above_threshold';
  return state;
}

export async function shadowGeneration(args: {
  storage: JsonStorage;
  published: number;
  now: number;
  subscribers: ShadowSubscriber[];
  audienceKey: Uint8Array;
  publication?: Publication;
  recheck?: ThresholdRecheck;
  knownUnscored?: ReadonlySet<string>;
  snapshots: Map<string, RiverDetailSnapshot>;
  manifest?: string;
  clock?: () => number;
  current?: () => Promise<boolean>;
  superseded?: boolean;
  outcome: (deliveryKey: string) => ShadowOutcome;
  stillActive: (id: string) => Promise<boolean>;
}) {
  const { storage, published, now } = args;
  if (storage.kind !== 'local') throw new Error('Shadow simulation requires local storage');
  const key = checkpointKey(published);
  const record = empty(published);
  if (args.manifest !== undefined) record.manifest = args.manifest;
  // An untrusted future timestamp must never advance the durable watermark.
  if (!Number.isFinite(now) || !Number.isFinite(published) || now < published) {
    record.state = 'expired';
    record.reasons.push('invalid_publication_time');
    return record;
  }
  const publication = args.publication && { ...args.publication, commit: { ...args.publication.commit } };
  const audienceKey = new Uint8Array(args.audienceKey);
  const subscribers = snapshotAudience(args.subscribers);
  record.audienceMac = audienceProof(published, subscribers, audienceKey).audienceMac;
  const sameInput = (current: ShadowCheckpoint) => current.published === published &&
    current.manifest === record.manifest && current.audienceMac === record.audienceMac &&
    (current.state !== 'checked' || !publication || verifiedThresholdCheckpoint(current, publication, audienceKey));
  let last = now;
  function clock() {
    const current = args.clock?.() ?? now;
    if (!Number.isSafeInteger(current) || current < last) throw new Error('Invalid alert clock');
    return last = current;
  }
  // Validate before claiming to allow a new copy after an invalid or stale export.
  const ready = publication?.capture?.ready;
  const recheck = args.recheck;
  const stable = async () => !!recheck && await recheck.unchanged().catch(() => false);
  if (ready !== undefined && subscribers.some(row => row.isActive)) {
    if (!recheck || !await stable() || !validThresholdRefreshProof(recheck.proof, ready, clock())) {
      throw Error('Invalid threshold refresh');
    }
    record.refresh = { ...recheck.proof };
  }
  // Advancing the watermark does not claim work. If the process stops here,
  // exactly one retry must still be able to create the generation record.
  const watermark = await mutateJson<{ latest: number }>({
    storage, blobName: 'shadow/watermark.json', initial: { latest: -1 }, skipUnchanged: true,
    mutate: current => published > current.latest ? { latest: published } : current,
  });
  if (args.superseded || watermark.latest > published) {
    record.state = 'superseded';
    record.reasons.push('superseded');
  }
  let claimed = false;
  const existing = await mutateJson<ShadowCheckpoint | null>({
    storage, blobName: key, initial: null, skipUnchanged: true,
    mutate(current) {
      claimed = !current;
      if (current && !sameInput(current)) throw new Error('Conflicting alert publication');
      return current ?? record;
    },
  });
  if (!claimed || record.state === 'superseded') return existing!;
  if (now - published > 30 * minute) {
    record.state = 'expired';
    record.reasons.push('outside_window');
  } else {
    for (const alert of subscribers) {
      if (!alert.isActive) continue;
      const snapshot = args.snapshots.get(alert.riverSlug);
      // A new opt-in must not inherit another registration's simulated cooldown.
      const identity = createHash('sha256').update(JSON.stringify([alert.id, alert.registration ?? null])).digest('hex');
      const stateKey = 'shadow/state/' + identity + '.json';
      const initial: State = { generation: -1, lastState: alert.lastState, belowSince: alert.belowSince, lastTriggeredAt: alert.lastTriggeredAt };
      const previous = await storage.readJson<State>(stateKey) ?? initial;
      const matching = snapshot?.generatedAt === new Date(published).toISOString()
        && snapshot.result?.generatedAt === snapshot.generatedAt
        && snapshot.result.river?.slug === alert.riverSlug;
      record.evaluated++;
      if (!snapshot && args.knownUnscored?.has(alert.riverSlug)) {
        // Count the no-send decision in the signed audience. Continue through
        // prior-handoff recovery and the normal null-snapshot skip below.
        record.catalogHeld = (record.catalogHeld ?? 0) + 1;
      } else if (!matching) { record.failed++; record.reasons.push('missing_generation_detail'); }
      const attempt = alert.attempt;
      const handoff = alert.generationSentAt ?? (attempt?.state === 'pending' ? attempt.recordedAt : null);
      if (handoff) {
        // Recovery of an existing event is neither a new hypothetical send
        // nor confirmation of successful device delivery.
        record.priorRecovered = (record.priorRecovered ?? 0) + 1;
        await mutateJson({ storage, blobName: stateKey, initial, skipUnchanged: true, mutate: state =>
          state.generation >= published ? state : { ...state, generation: published, lastState: 'at_or_above_threshold' as const,
            belowSince: null, lastTriggeredAt: later(state.lastTriggeredAt, handoff) } });
        continue;
      }
      if (attempt?.state === 'pending') {
        record.priorPending = (record.priorPending ?? 0) + 1;
        continue;
      }
      if ((alert.decisionGeneration && Date.parse(alert.decisionGeneration) > published) ||
          (attempt && Date.parse(attempt.generatedAt) >= published)) {
        record.priorBlocked = (record.priorBlocked ?? 0) + 1;
        continue;
      }
      // A later source decision supersedes simulated state, without
      // discarding this observer's uncertainty or shortening a cooldown.
      const newer = alert.decisionGeneration && Date.parse(alert.decisionGeneration) > previous.generation;
      const trigger = later(previous.lastTriggeredAt, alert.lastTriggeredAt);
      const effective = { ...alert, ...previous,
        lastState: newer ? alert.lastState : previous.lastState,
        belowSince: newer ? alert.belowSince : previous.belowSince,
        lastTriggeredAt: attempt?.state === 'released' ? later(trigger, attempt.reservedAt) : trigger };
      const decision = evaluateAlertSnapshot(effective, matching ? snapshot! : null, new Date(now));
      if (decision.status !== 'trigger') {
        if (decision.status === 'stay_below' || (decision.status === 'skip' || decision.status === 'stay_above') && !previous.belowSince) continue;
        await mutateJson({ storage, blobName: stateKey, initial, skipUnchanged: true, mutate: state =>
          state.generation !== previous.generation || state.generation >= published ? state : transition(state, decision, published) });
        continue;
      }
      record.eligible++;
      const deliveryKey = riverAlertDeliveryKey(alert, decision.snapshot);
      // Reserve the crossing before invoking the fake provider. Unknown results
      // remain quarantined until an observed drop. Never replay a lost ticket.
      let reserved = false;
      await mutateJson({ storage, blobName: stateKey, initial, skipUnchanged: true, mutate: current => {
        reserved = current.generation === previous.generation && current.generation < published && !current.uncertain;
        return reserved ? { ...current, generation: published, uncertain: deliveryKey, lastState: 'at_or_above_threshold' as const,
          belowSince: null, lastTriggeredAt: new Date(now).toISOString() } : current;
      } });
      if (!reserved) { record.suppressed++; continue; }
      const active = await args.stillActive(alert.id);
      const latest = await storage.readJson<{ latest: number }>('shadow/watermark.json');
      // The lookup can take us past winter expiry or the shorter advice window.
      const pinned = latest?.latest === published && (!args.current || await args.current().catch(() => false));
      if (!pinned) record.reasons.push('publication_changed');
      const unchanged = !record.refresh || await stable();
      const attempted = clock();
      if (!unchanged || (record.refresh && !validThresholdRefreshProof(record.refresh, ready!, attempted))) {
        throw Error('Changed or expired threshold inputs');
      }
      const current = attempted - published <= 30 * minute &&
        (alert.deliveryMethod !== 'push' || thresholdPushExpiration(decision.snapshot) * 1000 > attempted) &&
        evaluateAlertSnapshot(effective, decision.snapshot, new Date(attempted)).status === 'trigger';
      if (!current) record.reasons.push('eligibility_expired');
      const outcome = active && current && pinned ? args.outcome(deliveryKey) : 'cancelled';
      if (outcome === 'crash-after-acceptance') throw new Error('simulated_interruption');
      const accepted = outcome === 'pending' || outcome === 'receipt';
      if (outcome === 'dry-run') {
        record.wouldSend = (record.wouldSend ?? 0) + 1;
      } else if (accepted) {
        record.accepted++;
        if (outcome === 'receipt') record.receipts++;
        else { record.unresolved++; record.reasons.push('receipt_pending'); }
      } else if (outcome === 'cancelled') record.suppressed++;
      else { record.failed++; record.reasons.push(outcome === '429' ? 'rate_limited' : 'provider_configuration'); }
      await mutateJson({ storage, blobName: stateKey, initial, skipUnchanged: true, mutate: current =>
        current.generation !== published || current.uncertain !== deliveryKey ? current
          : accepted || outcome === 'dry-run' ? { ...current, uncertain: undefined, lastTriggeredAt: new Date(attempted).toISOString() }
            : { ...previous, generation: published } });
    }
    // A changed copy after a reservation leaves the claim unconfirmed. Never
    // give it weekly credit or retry a possibly consumed crossing.
    if (record.refresh && !await stable()) throw Error('Changed threshold inputs');
    record.checked = clock();
    if (record.refresh && !validThresholdRefreshProof(record.refresh, ready!, record.checked)) {
      throw Error('Expired threshold inputs');
    }
    record.state = 'checked';
  }
  record.reasons = [...new Set(record.reasons)];
  if (record.state === 'checked' && publication) record.seal = checkpointSeal(record, publication, audienceKey);
  // Serialize completion with competing claim readers. A direct local write
  // truncates the file first and can expose an empty checkpoint to a retry.
  const completed = await mutateJson<ShadowCheckpoint | null>({
    storage, blobName: key, initial: null, skipUnchanged: true,
    mutate(current) {
      if (!current || !sameInput(current)) throw new Error('Lost or conflicting shadow claim');
      return current.state === 'claimed' ? record : current;
    },
  });
  return completed!;
}

export function auditInterval(slot: number, now: number, published?: number, checkpoint?: ShadowCheckpoint) {
  if (published === undefined) return now - slot > 10 * minute ? ['producer_stalled'] : [];
  if (!Number.isFinite(published) || published > now) {
    return ['invalid_publication_time', ...(now - slot > 10 * minute ? ['producer_stalled'] : [])];
  }
  const issues: string[] = published - slot > 10 * minute ? ['producer_stalled'] : [];
  if (checkpoint && checkpoint.published !== published) {
    issues.push('generation_mismatch');
    checkpoint = undefined;
  }
  issues.push(...(checkpoint?.reasons ?? []));
  const checked = checkpoint?.checked;
  const valid = checkpoint?.state === 'checked' && checked !== undefined
    && Number.isFinite(checked) && checked >= published && checked <= now;
  if (!valid && (checked !== undefined || checkpoint?.state === 'checked')) issues.push('invalid_checkpoint_time');
  if (now - published > 10 * minute && (!valid || checked - published > 10 * minute)) {
    issues.push('consumer_stalled');
    if (checkpoint?.state === 'claimed') issues.push('outcome_unknown');
  }
  return issues;
}
