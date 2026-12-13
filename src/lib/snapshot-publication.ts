import { frozenPublication, preservePublication, rawPublicationKey } from './frozen-publication';
import { createJsonStorage, parseContainerSas, mutateJson, type JsonStorage } from './blob-storage';
import { producerCommit, producerKey, validProducerCommit, validProducerSlot, type ProducerCommit, type ProducerSlot } from './alert-producer-inventory';
import type { Catalog } from './alert-publication';
import type { RiverSummarySnapshot } from './river-snapshots';

type LocalObservation = {
  commit: ProducerCommit;
  source: Pick<JsonStorage, 'kind' | 'readJson'>;
  latest: Pick<JsonStorage, 'kind' | 'readJsonWithEtag'>;
};

export interface PublicationJournal {
  storage: JsonStorage;
  // Supplied independently by the owner, never guessed from a delayed generation.
  slot: number;
  activeRecipients: number | null;
  clock: () => number;
  manualStartedAt?: number;
  archive?: boolean;
  observe?: (event: LocalObservation) => Promise<void>;
}

// Disabled unless the scheduler explicitly supplies this invocation's UTC slot.
// The worker can record counts and hashes but cannot load the subscriber list.
export function workerPublicationJournal(argv: string[], env: NodeJS.ProcessEnv): PublicationJournal | undefined {
  const flags = argv.filter(value => value.startsWith('--publication-slot-ms'));
  const archiveFlags = argv.filter(value => value.startsWith('--archive-publication'));
  if (archiveFlags.length && (!flags.length || archiveFlags.length !== 1 || archiveFlags[0] !== '--archive-publication')) {
    throw Error('Archival requires one explicit archive flag and a publication slot');
  }
  if (!flags.length) return;
  const match = flags[0].match(/^--publication-slot-ms=(\d{13})$/);
  const slot = Number(match?.[1]);
  if (flags.length !== 1) throw Error('Exactly one publication slot is required');
  return publicationJournal(slot, env, archiveFlags.length === 1);
}

// The API owns admission time. Never use client parameters, scoring completion
// or an inferred scheduled worker timestamp to identify a manual refresh.
export function manualPublicationJournal(started: number, env: NodeJS.ProcessEnv): PublicationJournal | undefined {
  const mode = env.RIVER_SNAPSHOT_MANUAL_JOURNAL?.trim();
  if (!mode || mode === 'off') return;
  if ((mode !== 'metadata' && mode !== 'archive') || !Number.isSafeInteger(started) || started > Date.now()) {
    throw Error('Invalid manual journal configuration');
  }
  const slot = Math.floor((started - 420_000) / 1_800_000) * 1_800_000 + 420_000;
  return { ...publicationJournal(slot, env, mode === 'archive'), manualStartedAt: started };
}

function publicationJournal(slot: number, env: NodeJS.ProcessEnv, archive: boolean): PublicationJournal {
  const target = env.RIVER_SNAPSHOT_JOURNAL_CONTAINER_SAS_URL?.trim();
  const source = env.RIVER_SNAPSHOT_CONTAINER_SAS_URL?.trim();
  const journal = parseContainerSas(target);
  const snapshots = parseContainerSas(source);
  if (slot < 0 || !Number.isSafeInteger(slot) || slot > Date.now() || slot % 1_800_000 !== 420_000 ||
      !journal || !snapshots || !journal.query || !journal.base.startsWith('https://') ||
      !snapshots.base.startsWith('https://') || journal.base === snapshots.base ||
      !/^\/[a-z0-9-]+$/.test(new URL(journal.base).pathname)) {
    throw Error('A scheduled UTC slot and separate private publication storage are required');
  }
  const storage = createJsonStorage({
    containerSasUrl: target, requireBlobContainer: true, localDirectory: '', label: 'publication journal',
    validate: value => !!value && typeof value === 'object' && 'slot' in value && value.slot === slot,
  });
  return { slot, storage, activeRecipients: null, clock: Date.now, archive };
}

type Attempt = Pick<ProducerCommit, 'generated' | 'summaryHash' | 'activeRecipients' | 'manualStartedAt'>;
type OpenSlot = { slot: number; pending: Attempt[]; commits: ProducerCommit[] };
type Ledger = OpenSlot | ProducerSlot;

function open(value: Ledger, slot: number): asserts value is OpenSlot {
  if (!value || value.slot !== slot || 'closedAt' in value || !('pending' in value) ||
      !Array.isArray(value.pending) || !Array.isArray(value.commits)) throw Error('Invalid or closed publication slot');
  const generations = new Set<number>();
  for (const row of [...value.pending, ...value.commits]) {
    if (!row || !Number.isSafeInteger(row.generated) || row.generated < slot || generations.has(row.generated) ||
        typeof row.summaryHash !== 'string' || !/^[0-9a-f]{64}$/.test(row.summaryHash) ||
        (row.activeRecipients !== null && (!Number.isSafeInteger(row.activeRecipients) || row.activeRecipients < 0))) {
      throw Error('Invalid publication attempt');
    }
    generations.add(row.generated);
  }
}

// Pending or ambiguous attempts never authorize observation. Other concurrent
// attempts may still be in flight and must be reconciled at final closure.
export function confirmedOpenCommit(ledger: unknown, slot: number, generated: number, now: number) {
  if (!ledger || typeof ledger !== 'object') throw Error('Missing publication ledger');
  const value = ledger as Ledger;
  open(value, slot);
  const row = value.commits.find(item => item.generated === generated);
  if (!row || row.writeStarted === undefined || !validProducerCommit(row, slot, now)) {
    throw Error('Unconfirmed publication');
  }
  return row;
}

// Validate the observer before the first public storage read. Reserve a slot
// only after the existing summary admits this generation.
export function planPublication(journal: PublicationJournal, summary: RiverSummarySnapshot,
  snapshots: JsonStorage, prefix: string, routes: { name: string; payload: unknown }[], catalog: Catalog) {
  const { slot, activeRecipients, clock, storage, observe, manualStartedAt } = journal;
  const attemptAt = clock();
  const { generated, summaryHash } = producerCommit(summary, attemptAt, activeRecipients);
  if (!Number.isSafeInteger(slot) || slot < 0 || slot % 1_800_000 !== 420_000 || slot > generated ||
      (manualStartedAt !== undefined && (!Number.isSafeInteger(manualStartedAt) || manualStartedAt < slot ||
        manualStartedAt >= slot + 1_800_000 || manualStartedAt > generated)) ||
      !prefix || prefix.split('/').some(part => !/^[a-zA-Z0-9_-]+$/.test(part)) ||
      storage === snapshots || (observe && (storage.kind !== 'local' || snapshots.kind !== 'local'))) {
    throw Error('Invalid publication journal configuration');
  }
  return { journal, summary, snapshots, prefix, routes, attemptAt, generated, summaryHash, catalog };
}

// Use one CAS-protected document per slot. Until explicitly closed it cannot be
// mistaken for a complete producer inventory, even after a process restart.
export async function beginPublication(plan: ReturnType<typeof planPublication>) {
  const { journal, summary, snapshots, prefix, routes, attemptAt, generated, summaryHash } = plan;
  const { slot, activeRecipients, clock, storage, observe, manualStartedAt } = journal;
  const attempt = { generated, summaryHash, activeRecipients, ...(manualStartedAt === undefined ? {} : { manualStartedAt }) };
  const options = { storage, blobName: producerKey(slot), initial: { slot, pending: [], commits: [] } };
  await mutateJson<Ledger>({ ...options, mutate(current) {
    open(current, slot);
    if ([...current.pending, ...current.commits].some(row => row.generated === generated)) {
      throw Error('Duplicate publication generation');
    }
    current.pending.push(attempt);
    return current;
  } }).catch(() => { throw Error('Unable to reserve publication attempt'); });
  const detailManifest = journal.archive
    ? await preservePublication(storage, slot, generated, summary, prefix, routes, plan.catalog)
        .catch(() => { throw Error('Unable to preserve publication archive'); })
    : undefined;
  return async (writeStarted: number) => {
    const published = clock();
    if (!Number.isSafeInteger(writeStarted) || writeStarted < attemptAt || published < writeStarted ||
        !Number.isSafeInteger(published)) throw Error('Invalid publication clock');
    const commit: ProducerCommit = { ...attempt, writeStarted, published,
      ...(detailManifest === undefined ? {} : { detailManifest }) };
    await mutateJson<Ledger>({ ...options, mutate(current) {
      open(current, slot);
      const pending = current.pending.find(row => row.generated === generated);
      if (!pending || pending.manualStartedAt !== manualStartedAt || pending.summaryHash !== summaryHash || pending.activeRecipients !== activeRecipients) {
        throw Error('Missing publication attempt');
      }
      current.pending = current.pending.filter(row => row !== pending);
      current.commits.push(commit);
      return current;
    } });
    if (!observe) return;
    // Local-only, read-only views. The worker has no provider or subscriber dependency.
    await observe({
      commit,
      source: detailManifest
        ? await frozenPublication(await storage.readJson(rawPublicationKey(generated)), slot, generated)
        : { kind: snapshots.kind, readJson: name => snapshots.readJson(snapshotKey(prefix, name)) },
      latest: { kind: snapshots.kind, readJsonWithEtag: name => snapshots.readJsonWithEtag(snapshotKey(prefix, name)) },
    });
  };
}

function snapshotKey(prefix: string, name: string) {
  if (!/^(?:summary|details\/[a-z0-9-]+|detail-buckets-v1\/\d{2})\.json$/.test(name)) throw Error('Invalid observation path');
  return prefix + '/' + name;
}

// Join a frozen, independently closed scheduler export with the writer's open
// ledger. Neither an evaluation nor an audience collected by the consumer
// proves that a publication exists or how many recipients were active.
export interface PublicationClosure {
  slot: number;
  closedAt: number;
  attempts: Attempt[];
}

export function reconcilePublicationSlot(ledger: OpenSlot, closure: PublicationClosure, now: number): ProducerSlot {
  const { slot, closedAt, attempts } = closure;
  open(ledger, slot);
  if (!Array.isArray(attempts) || !attempts.length || ledger.pending.length ||
      attempts.length !== ledger.commits.length) throw Error('Incomplete publication inventory');
  const commits = ledger.commits.map(row => {
    const match = attempts.find(attempt => attempt.generated === row.generated);
    if (!match || match.manualStartedAt !== row.manualStartedAt || match.summaryHash !== row.summaryHash || row.writeStarted === undefined ||
        (row.activeRecipients !== null && row.activeRecipients !== match.activeRecipients) ||
        (match.activeRecipients !== null && (!Number.isSafeInteger(match.activeRecipients) || match.activeRecipients < 0))) {
      throw Error('Conflicting publication evidence');
    }
    const { generated, published, writeStarted, summaryHash } = row;
    return { generated, published, writeStarted, summaryHash, activeRecipients: match.activeRecipients,
      ...(row.manualStartedAt === undefined ? {} : { manualStartedAt: row.manualStartedAt }),
      ...(row.detailManifest === undefined ? {} : { detailManifest: row.detailManifest }) };
  }).sort((a, b) => a.generated - b.generated);
  const result = { slot, closedAt, commitCount: commits.length, commits };
  if (!validProducerSlot(result, slot, now)) throw Error('Invalid publication closure');
  return result;
}

// The independent scheduler must have finished accounting for every attempt.
// An absent ledger never proves an empty slot.
export async function sealPublicationSlot(storage: JsonStorage, slot: number, expected: number[], closedAt: number) {
  if (storage.kind !== 'local') throw Error('Seal only a complete local producer export');
  return mutateJson<Ledger | null>({
    storage, blobName: producerKey(slot), initial: null, skipUnchanged: true,
    mutate(current) {
      if (!current) throw Error('Missing publication ledger');
      const ids = new Set(expected);
      if (!ids.size || ids.size !== expected.length || current.commits.length !== ids.size ||
          current.commits.some(row => !ids.has(row.generated))) throw Error('Incomplete publication inventory');
      if ('closedAt' in current) {
        if (!validProducerSlot(current, slot, closedAt)) throw Error('Invalid publication inventory');
        return current;
      }
      open(current, slot);
      if (current.pending.length) throw Error('Unconfirmed publication attempts');
      const commits = current.commits.sort((a, b) => a.generated - b.generated);
      const closed = { slot, closedAt, commitCount: commits.length, commits };
      if (!validProducerSlot(closed, slot, closedAt)) throw Error('Invalid publication inventory');
      return closed;
    },
  });
}
