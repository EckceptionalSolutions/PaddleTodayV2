// A local copy of the writer acknowledgement triggers this rehearsal. No provider
// callbacks, release switches, clock overrides in the CLI or producer writes.
import { audienceProof, isThresholdEvidenceId, type ShadowSubscriber } from './alert-audience';
import { observeOpenPublication } from './alert-generation-owner';
import { producerKey } from './alert-producer-inventory';
import type { Catalog, LocalReader } from './alert-publication';
import { checkpointKey } from './alert-shadow';
import { verifyCapture, type CapturePins } from './notification-capture';
import { observeOpenArea, readProof, verifiedAreaEnabled, type AreaMember } from './area-shadow';
import type { JsonStorage } from './blob-storage';
import { confirmedOpenCommit } from './snapshot-publication';

interface Inputs {
  producer: LocalReader;
  latest: Pick<JsonStorage, 'kind' | 'readJson' | 'readJsonWithEtag' | 'readEtag'>;
  storage: JsonStorage;
  catalog: Catalog;
  slot: number;
  generated: number;
  clock: () => number;
  key: Uint8Array;
  pins?: CapturePins;
}
type Failure = 'roster' | 'configuration' | 'checkpoint' | 'observation';
type Result = { status: 'disabled' } | { status: 'unverified'; reason: Failure } |
  { status: 'timely' | 'late'; evaluated: number; wouldSend: number; suppressed: number; inWindow?: number; elapsedMs: number; priorPending?: number; priorRecovered?: number; priorBlocked?: number };

export async function observeNotificationGeneration(inputs: Inputs) {
  const { slot, generated, producer, latest, storage, clock } = inputs;
  if ([producer, latest, storage].some(r => r.kind !== 'local') || new Set([producer, latest, storage]).size !== 3 ||
      !Number.isSafeInteger(slot) || slot < 0 || slot % 1_800_000 !== 420_000 ||
      !Number.isSafeInteger(generated) || generated < slot || inputs.key.length !== 32) {
    throw new Error('Invalid local observer inputs');
  }
  const key = new Uint8Array(inputs.key);
  const ledger = await producer.readJson(producerKey(slot));
  const commit = confirmedOpenCommit(ledger, slot, generated, clock());
  // All three paths must see the same acknowledgement as the signatures.
  // Mutable latest boards and cancellation checks still go to their own source.
  const pinned: LocalReader = {
    kind: 'local',
    async readJson<T>(name: string) {
      return name === producerKey(slot) ? ledger as T : producer.readJson<T>(name);
    },
  };
  const started = commit.writeStarted!;
  const proof = inputs.pins && await readProof(storage, commit, key);
  if (inputs.pins && !proof) throw Error('Missing area proof');
  const capture = inputs.pins && proof
    ? await verifyCapture(storage, slot, commit, proof.seal, inputs.pins, clock()) : undefined;
  function result(checked: number, evaluated: number, wouldSend: number, suppressed: number, inWindow?: number): Result {
    const elapsedMs = checked - started;
    if (!Number.isSafeInteger(checked) || checked < (capture?.ready ?? commit.published) || checked > clock() ||
        ![evaluated, wouldSend, suppressed, inWindow ?? 0].every(n => Number.isSafeInteger(n) && n >= 0) ||
        wouldSend + suppressed > evaluated || (inWindow !== undefined && inWindow !== wouldSend + suppressed)) {
      return { status: 'unverified', reason: 'checkpoint' };
    }
    return { status: elapsedMs <= 600_000 ? 'timely' : 'late', evaluated, wouldSend, suppressed, inWindow, elapsedMs };
  }

  async function threshold(): Promise<Result> {
    const subscribers = await producer.readJson<ShadowSubscriber[]>('rosters/threshold/' + generated + '.json');
    if (!Array.isArray(subscribers)) return { status: 'unverified', reason: 'roster' };
    const active = new Map(subscribers.filter(s => s.isActive).map(s => [s.id, s]));
    async function currentRoster() {
      const current = await latest.readJson<ShadowSubscriber[]>('threshold.json');
      if (!Array.isArray(current) || current.some(row => row.isActive && !isThresholdEvidenceId(row.id))) {
        throw new Error('Missing or invalid current subscriptions');
      }
      // Validate shape and unique active identities. This is a cancellation
      // check only. It must never substitute for the independent audience MAC.
      audienceProof(generated, current, key);
      return current;
    }
    // Avoid stranding a durable claim on a missing export. An existing
    // checkpoint remains replayable after later cancellations.
    if (active.size && !await storage.readJson(checkpointKey(generated))) {
      if (!await currentRoster().catch(() => null)) return { status: 'unverified', reason: 'roster' };
    }
    const record = await observeOpenPublication({
      ...inputs, producer: pinned, capture, subscribers, audienceKey: key,
      async stillActive(id) {
        const original = active.get(id);
        const current = (await currentRoster()).find(r => r.isActive && r.id === id);
        // Compare every signed decision input, including an event or a
        // competing reservation that appeared after the original snapshot.
        return !!original && !!current && audienceProof(generated, [original], key).audienceMac ===
          audienceProof(generated, [current], key).audienceMac;
      },
    });
    if (record.state !== 'checked' || record.checked === undefined || record.reasons.length ||
        record.evaluated !== active.size || record.failed !== 0 || record.accepted !== 0 || record.unresolved !== 0 || record.receipts !== 0 ||
        record.eligible !== (record.wouldSend ?? 0) + record.suppressed) return { status: 'unverified', reason: 'checkpoint' };
    const checked = result(record.checked, record.evaluated, record.wouldSend ?? 0, record.suppressed);
    if (checked.status !== 'timely' && checked.status !== 'late') return checked;
    return { ...checked, priorPending: record.priorPending ?? 0, priorRecovered: record.priorRecovered ?? 0,
      priorBlocked: record.priorBlocked ?? 0 };
  }

  async function area(mode: 'today' | 'weekend'): Promise<Result> {
    const enabled = proof?.enabled ?? await verifiedAreaEnabled(storage, commit, key).catch(() => null);
    if (enabled === null) return { status: 'unverified', reason: 'configuration' };
    if (!enabled) return { status: 'disabled' };
    const active = await producer.readJson<AreaMember[]>('rosters/area/' + generated + '.json');
    if (!Array.isArray(active)) return { status: 'unverified', reason: 'roster' };
    const record = await observeOpenArea({ ...inputs, producer: pinned, capture, key, mode, active });
    return result(record.checked, record.evaluated, record.wouldSend, record.suppressed, record.inWindow);
  }

  // One missing forecast must not prevent a threshold or Today observation.
  // Never surface raw export data or exception text in the diagnostic.
  const failure = (): Result => ({ status: 'unverified', reason: 'observation' });
  const [route, today, weekend] = await Promise.all([
    threshold().catch(failure), area('today').catch(failure), area('weekend').catch(failure),
  ]);
  const timely = route.status === 'timely' && ((today.status === 'timely' && weekend.status === 'timely') ||
    (today.status === 'disabled' && weekend.status === 'disabled'));
  return { slot, generated, threshold: route, today, weekend, timely };
}
