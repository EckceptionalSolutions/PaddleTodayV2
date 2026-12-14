import { archiveCommittedPublication, archiveVerifiedDetails, producerCommit, producerKey, validProducerSlot, type ProducerCommit, type ProducerSlot } from './alert-producer-inventory';
import { readAlertPublication, type Catalog, type LocalReader } from './alert-publication';
import { checkpointKey, shadowGeneration, verifiedThresholdCheckpoint, type ShadowCheckpoint, type ShadowSubscriber } from './alert-shadow';
import { withJsonStorageLock, type JsonStorage } from './blob-storage';
import { captureLocalPublicationHistory, localHistoryVerifier } from './history';
import { audiencePath, audienceProof, isThresholdEvidenceId, readAudience, snapshotAudience } from './alert-audience';
import { confirmedOpenCommit } from './snapshot-publication';
import { frozenPublication, rawPublicationKey } from './frozen-publication';
import type { PublicationEvent } from './alert-coverage';
import type { RiverSummarySnapshot } from './river-snapshots';

const hour = 3_600_000;

// This is an isolated, single-process rehearsal. The latest commit is read
// separately from the immutable event source. There is no sender argument.
interface Observation {
  capture?: import('./notification-capture').CaptureBinding;
  recheck?: import('./alert-shadow').ThresholdRecheck;
  storage: JsonStorage;
  source: LocalReader;
  latest: Pick<JsonStorage, 'kind' | 'readJsonWithEtag' | 'readEtag'>;
  catalog: Catalog;
  slot: number;
  commit: ProducerCommit;
  subscribers: ShadowSubscriber[];
  audienceKey: Uint8Array;
  stillActive: (id: string) => Promise<boolean>;
  clock: () => number;
}

export async function observeAlertCommit(args: Observation) {
  return observe(args, false);
}

// Read an exported writer acknowledgment immediately. Never update the producer
// tally, manufacture a slot closure or substitute mutable latest for the archive.
export async function observeOpenPublication(args: Omit<Observation, 'commit' | 'source'> & {
  producer: LocalReader;
  generated: number;
}) {
  const { producer, storage, latest, slot, generated, clock } = args;
  if ([producer, storage, latest].some(store => store.kind !== 'local') || producer === storage ||
      !Number.isSafeInteger(slot) || slot < 0 || slot % 1_800_000 !== 420_000 ||
      !Number.isSafeInteger(generated) || generated < slot) throw new Error('Invalid local observation');
  const subscribers = snapshotAudience(args.subscribers);
  const audienceKey = new Uint8Array(args.audienceKey);
  const commit = confirmedOpenCommit(await producer.readJson(producerKey(slot)), slot, generated, clock());
  const source: LocalReader = commit.detailManifest
    ? await frozenPublication(await producer.readJson(rawPublicationKey(generated)), slot, generated)
    : { kind: 'local', readJson: name => producer.readJson('raw/' + generated + '/' + name) };
  return observe({ storage, latest, slot, clock, catalog: args.catalog, stillActive: args.stillActive,
    commit, source, subscribers, audienceKey, capture: args.capture, recheck: args.recheck }, true);
}

async function observe(args: Observation, beforeClosure: boolean) {
  const { storage, source, latest, catalog, slot, commit, clock } = args;
  const { generated, published } = commit;
  if ([storage, source, latest].some(store => store.kind !== 'local')) throw new Error('Local observation only');
  const roster = snapshotAudience(args.subscribers);
  const audienceKey = new Uint8Array(args.audienceKey);
  return withJsonStorageLock('shadow:commit-owner', async () => {
    const received = clock();
    if (!Number.isSafeInteger(received) || received < published) throw new Error('Invalid observation time');
    if (!Number.isSafeInteger(generated) || generated < 0 || generated > published) throw new Error('Invalid generation');
    const subscribers = roster.filter(row => row.isActive === true);
    const ids = new Set(subscribers.map(row => row.id));
    const routes = new Set(catalog.slugs);
    const invalid = ids.size !== subscribers.length || roster.some(row => typeof row.isActive !== 'boolean') ||
      subscribers.some(row => !isThresholdEvidenceId(row.id) ||
        (!routes.has(row.riverSlug) && !catalog.knownUnscored?.has(row.riverSlug)) || !['good', 'strong'].includes(row.threshold));
    // The open writer does not see subscriptions. A missing tally can defer
    // to the independent audience proof below, including for an empty roster.
    // The audit separately requires the final, confirmed count for credit.
    const awaitingCount = beforeClosure && commit.activeRecipients === null;
    if (invalid || (!awaitingCount && commit.activeRecipients !== subscribers.length)) {
      await archiveVerifiedDetails(storage, source, catalog, slot, commit);
      throw new Error(invalid ? 'Invalid shadow roster' : 'Unconfirmed shadow population');
    }

    // The publisher count alone cannot distinguish an opt-out followed by a
    // different signup. Compare with a separately captured roster, even on retry.
    const expected = readAudience(await storage.readJson(audiencePath(generated)).catch(() => null),
      generated, subscribers.length);
    let actual;
    try {
      actual = audienceProof(generated, subscribers, audienceKey);
    } catch (error) {
      await archiveVerifiedDetails(storage, source, catalog, slot, commit);
      throw error;
    }
    if (!expected || expected.audienceMac !== actual.audienceMac || (args.capture &&
        (received < args.capture.ready || actual.audienceMac !== args.capture.audienceMac))) {
      await archiveVerifiedDetails(storage, source, catalog, slot, commit);
      throw new Error('Unconfirmed shadow audience');
    }

    const prior = await storage.readJson<ShadowCheckpoint>(checkpointKey(generated));
    if (prior) {
      if (prior.audienceMac !== actual.audienceMac) throw new Error('Conflicting shadow audience');
      if (prior.state === 'checked' && !verifiedThresholdCheckpoint(prior, { slot, commit, capture: args.capture }, audienceKey)) {
        throw new Error('Conflicting threshold checkpoint evidence');
      }
      const events = await storage.readJson<PublicationEvent[]>('publications.json');
      const matches = events?.filter(event => event.generated === generated);
      if ((commit.detailManifest !== undefined && prior.manifest !== commit.detailManifest) ||
          prior.published !== generated || !matches?.length || matches.some(event => event.slot !== slot || event.published !== published ||
          event.recipients !== subscribers.length || event.manifest !== prior.manifest)) throw new Error('Conflicting shadow replay');
      // A preserved summary hash alone cannot establish current scoring identity.
      const archived = await readAlertPublication({
        kind: 'local', readJson: name => storage.readJson('archive/' + generated + '/' + name),
      }, catalog, generated);
      if (archived.manifest !== prior.manifest || archived.summaryHash !== commit.summaryHash) {
        throw new Error('Conflicting shadow commit');
      }
      return prior;
    }

    const publication = await archiveCommittedPublication(storage, source, catalog, slot, commit, subscribers.length);
    const head = await latest.readJsonWithEtag<RiverSummarySnapshot>('summary.json');
    const version = head.etag;
    const matches = !!version && !!head.value && head.value.generatedAt === new Date(generated).toISOString()
      && producerCommit(head.value, published, subscribers.length).summaryHash === commit.summaryHash;
    const now = clock();
    if (!Number.isSafeInteger(now) || now < received) throw new Error('Invalid observation clock');
    return shadowGeneration({
      storage, published: generated, now, clock, subscribers, audienceKey, publication: { slot, commit, capture: args.capture }, ...publication,
      knownUnscored: catalog.knownUnscored,
      stillActive: args.stillActive, superseded: !matches, recheck: args.recheck,
      current: async () => matches && version === (latest.readEtag ? await latest.readEtag('summary.json')
        : (await latest.readJsonWithEtag('summary.json')).etag),
      outcome: () => 'dry-run',
    });
  });
}

// Drain independently of evaluation, even for zero subscribers. Never rescore
// an hour or switch to a newer generation when its original archive is missing.
export async function recordPublicationHour(
  storage: JsonStorage, catalog: Catalog, utcHour: number, clock: () => number, auditStartHour?: number,
) {
  if (storage.kind !== 'local' || !Number.isSafeInteger(utcHour) || utcHour < 0) throw new Error('Invalid local history hour');
  return withJsonStorageLock('shadow:history-owner', async () => {
    const key = 'history/' + utcHour + '.json';
    const now = clock();
    if (!Number.isSafeInteger(now)) throw new Error('Invalid history clock');
    // Select from the producer inventory. A missed consumer event must never
    // promote the next archived sample to first place.
    const due = utcHour * hour;
    if (auditStartHour !== undefined && (!Number.isSafeInteger(auditStartHour) || auditStartHour < 0 ||
      utcHour < auditStartHour || utcHour - auditStartHour >= 168 || due > now)) throw new Error('Outside history window');
    const slots = new Set<number>();
    const candidates: (ProducerCommit & { slot: number })[] = [];
    for (const name of await storage.listJsonNames('producer/')) {
      const match = /^producer\/(\d+)\.json$/.exec(name);
      if (!match) throw new Error('Invalid producer path');
      const slot = Number(match[1]);
      if (auditStartHour !== undefined && slot < auditStartHour * hour) throw new Error('Outside history window');
      if (slot >= due + hour || slot > now) continue;
      const source = await storage.readJson<ProducerSlot>(name);
      if (!validProducerSlot(source, slot, now)) throw new Error('Invalid history inventory');
      slots.add(slot);
      for (const commit of source.commits) {
        if (Math.floor(commit.published / hour) === utcHour) candidates.push({ ...commit, slot });
      }
    }
    // A manual attempt in an earlier slot can publish after the hour changes.
    // Never permanently select a later archive before those slots are closed.
    if (auditStartHour !== undefined) {
      for (let slot = auditStartHour * hour + 420_000; slot <= due + 420_000; slot += 1_800_000) {
        if (!slots.has(slot)) throw new Error('Incomplete history inventory');
      }
    }
    const first = candidates.sort((a, b) => a.published - b.published || a.generated - b.generated)[0];
    if (!first) throw new Error('Missing history publication');
    const { generated, published } = first;
    for (let slot = due + 420_000; slot <= published; slot += 1_800_000) {
      if (!slots.has(slot)) throw new Error('Incomplete history inventory');
    }
    const marker = await storage.readJson<Omit<PublicationEvent, 'recipients'>>('archive/' + generated + '/manifest.json');
    if (!marker || marker.slot !== first.slot || marker.generated !== generated || marker.published !== published ||
      candidates.some(c => c !== first && c.generated === generated)) throw new Error('Missing history archive');
    const { manifest } = marker;
    const existing = await storage.readJson<{ generated: number; recordedAt: number; manifest: string; routes: number }>(key);
    const publication = await readAlertPublication({
      kind: 'local', readJson: path => storage.readJson('archive/' + generated + '/' + path),
    }, catalog, generated);
    if ((first.detailManifest !== undefined && first.detailManifest !== publication.manifest) ||
        first.summaryHash !== publication.summaryHash || manifest !== publication.manifest) throw new Error('Changed history archive');
    const results = [...publication.snapshots.values()].map(row => row.result);
    if (existing) {
      if (existing.routes !== results.length || existing.generated !== generated || existing.manifest !== manifest ||
          !Number.isSafeInteger(existing.recordedAt) || existing.recordedAt < published || existing.recordedAt > now) throw new Error('Conflicting history hour');
      await localHistoryVerifier(storage)(results, published);
      return existing;
    }
    const saved = await captureLocalPublicationHistory(storage, results, published);
    const recordedAt = clock();
    if (!Number.isSafeInteger(recordedAt) || recordedAt < now) throw new Error('Invalid history clock');
    const confirmation = { generated, recordedAt, manifest, routes: saved.routeCount };
    await storage.writeJson(key, confirmation, { ifNoneMatch: '*' });
    return confirmation;
  });
}
