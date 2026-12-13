import { createHash } from 'node:crypto';
import { readAlertPublication, type Catalog, type LocalReader } from './alert-publication';
import { mutateJson, type JsonStorage } from './blob-storage';
import type { PublicationEvent } from './alert-coverage';

export interface ProducerCommit {
  generated: number;
  published: number;
  /** Earliest possible commit time, before waiting for the storage acknowledgment. */
  writeStarted?: number;
  /** Present for an API publication, assigned by the server before scoring. */
  manualStartedAt?: number;
  summaryHash: string;
  /** Digest of the summary and all threshold details when private archival is enabled. */
  detailManifest?: string;
  // Independent registration count at publication. Unknown must never become zero.
  activeRecipients: number | null;
}

export interface ProducerSlot {
  slot: number;
  closedAt: number;
  commitCount: number;
  commits: ProducerCommit[];
}

export const producerKey = (slot: number) => 'producer/' + slot + '.json';
const timestamp = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 8_640_000_000_000_000;
const validSlot = (slot: number) => timestamp(slot) && slot % 1_800_000 === 420_000;

// Build from the producer's serialized summary at the commit boundary. The
// downstream export and its checkpoint cannot establish which commits exist.
export function producerCommit(
  summary: { generatedAt: string }, published: number, activeRecipients: number | null,
): ProducerCommit {
  const generated = Date.parse(summary.generatedAt);
  if (!timestamp(generated) || new Date(generated).toISOString() !== summary.generatedAt ||
    !timestamp(published) || published < generated) throw new Error('Invalid producer clock');
  if (activeRecipients !== null && (!Number.isSafeInteger(activeRecipients) || activeRecipients < 0)) {
    throw new Error('Invalid recipient count');
  }
  return { generated, published, activeRecipients, summaryHash: createHash('sha256').update(JSON.stringify(summary)).digest('hex') };
}

// A single confirmed commit can be observed before a slot is closed. This
// check deliberately makes no assertion about the completeness of its slot.
export function validProducerCommit(row: ProducerCommit, slot: number, now: number) {
  return !!row && validSlot(slot) && timestamp(row.generated) && row.generated >= slot &&
    timestamp(row.published) && row.published >= row.generated && row.published <= now &&
    (row.manualStartedAt === undefined || (timestamp(row.manualStartedAt) && row.manualStartedAt >= slot &&
      row.manualStartedAt < slot + 1_800_000 && row.manualStartedAt <= row.generated)) &&
    (row.writeStarted === undefined || (timestamp(row.writeStarted) && row.writeStarted >= row.generated &&
      row.writeStarted <= row.published)) &&
    (row.detailManifest === undefined || (typeof row.detailManifest === 'string' && /^[a-f0-9]{64}$/.test(row.detailManifest))) &&
    typeof row.summaryHash === 'string' && /^[a-f0-9]{64}$/.test(row.summaryHash);
}

// An empty or scheduled-only export cannot rule out a later manual admission
// until the entire UTC :07/:37 interval has elapsed. Open acknowledgements
// remain observable immediately via validProducerCommit.
export function validProducerSlot(value: ProducerSlot | null, slot: number, now: number): value is ProducerSlot {
  if (!value || typeof value !== 'object' || 'pending' in value || !validSlot(slot) || value.slot !== slot || !timestamp(value.closedAt) ||
    value.closedAt < slot + 1_800_000 || value.closedAt > now || !Array.isArray(value.commits) ||
    value.commitCount !== value.commits.length) return false;
  const unique = new Set<number>();
  for (const row of value.commits) {
    if (!validProducerCommit(row, slot, value.closedAt) || unique.has(row.generated)) return false;
    unique.add(row.generated);
  }
  return true;
}

// Single local storage owner. On restart, accept identical files but never
// replace an earlier generation, a conflicting closure or a partial winner.
async function immutable(storage: JsonStorage, name: string, value: unknown) {
  await mutateJson<unknown>({
    storage, blobName: name, initial: value, skipUnchanged: true,
    mutate(current) {
      if (JSON.stringify(current) !== JSON.stringify(value)) throw new Error('Conflicting publication export');
      return current;
    },
  });
}

export async function closeProducerSlot(storage: JsonStorage, record: ProducerSlot) {
  if (storage.kind !== 'local' || !validProducerSlot(record, record.slot, record.closedAt)) throw new Error('Invalid producer inventory');
  const { slot, closedAt, commitCount } = record;
  const commits = record.commits.map(({ generated, published, summaryHash, activeRecipients, writeStarted, detailManifest, manualStartedAt }) => ({
    ...(manualStartedAt === undefined ? {} : { manualStartedAt }),
    ...(detailManifest === undefined ? {} : { detailManifest }),
    generated, published, summaryHash, ...(writeStarted === undefined ? {} : { writeStarted }),
    activeRecipients: Number.isSafeInteger(activeRecipients) && activeRecipients !== null && activeRecipients >= 0
      ? activeRecipients : null,
  }))
    .sort((a, b) => a.generated - b.generated);
  await immutable(storage, producerKey(slot), { slot, closedAt, commitCount, commits });
}

// Capture a specific, already published export. Validate everything before
// copying, then append the journal row last. No fallbacks to current conditions.
export async function captureAlertPublication(
  storage: JsonStorage, source: LocalReader, catalog: Catalog,
  event: Omit<PublicationEvent, 'manifest'>,
) {
  const { slot, generated, published, recipients } = event;
  if (storage.kind !== 'local' || source.kind !== 'local' || !validSlot(slot)) throw new Error('Invalid local capture');
  const inventory = await storage.readJson<ProducerSlot>(producerKey(slot));
  if (!inventory || !validProducerSlot(inventory, slot, inventory.closedAt)) throw new Error('Missing producer inventory');
  const commit = inventory.commits.find(row => row.generated === generated && row.published === published);
  if (!commit) throw new Error('Unconfirmed publication');
  return archiveCommittedPublication(storage, source, catalog, slot, commit, recipients);
}

// The event consumer need not wait for the entire producer slot to close.
// The independent audit still requires that closure, even for empty slots.
export async function archiveCommittedPublication(
  storage: JsonStorage, source: LocalReader, catalog: Catalog, slot: number, commit: ProducerCommit, recipients: number,
) {
  if (!Number.isSafeInteger(recipients) || recipients < 0) throw new Error('Invalid local capture');
  const result = await archiveVerifiedDetails(storage, source, catalog, slot, commit);
  await journalAlertPublication(storage, slot, commit, recipients, result.manifest);
  return result;
}

export async function archiveVerifiedDetails(
  storage: JsonStorage, source: LocalReader, catalog: Catalog, slot: number, commit: ProducerCommit,
) {
  const { generated, published } = commit;
  if (storage.kind !== 'local' || source.kind !== 'local' || !validSlot(slot) || !timestamp(generated) ||
      generated < slot || !timestamp(published) || published < generated) throw new Error('Invalid local capture');
  const raw = new Map<string, unknown>();
  const result = await readAlertPublication({
    kind: 'local',
    async readJson<T>(name: string) {
      const value = await source.readJson<T>(name);
      raw.set(name, value);
      return value;
    },
  }, catalog, generated);
  if (commit.detailManifest !== undefined && result.manifest !== commit.detailManifest) throw new Error('Mismatched producer details');
  if (result.summaryHash !== commit.summaryHash) throw new Error('Mismatched producer summary');
  const prefix = 'archive/' + generated + '/';
  for (const [name, value] of raw) {
    if (name !== 'summary.json') await immutable(storage, prefix + name, value);
  }
  await immutable(storage, prefix + 'summary.json', raw.get('summary.json'));
  await immutable(storage, prefix + 'manifest.json', { slot, generated, published, manifest: result.manifest });
  return result;
}

async function journalAlertPublication(
  storage: JsonStorage, slot: number, commit: ProducerCommit, recipients: number, manifest: string,
) {
  const { generated, published } = commit;
  const row = { slot, generated, published, recipients, manifest };
  await mutateJson<PublicationEvent[]>({
    storage, blobName: 'publications.json', initial: [], skipUnchanged: true,
    mutate(journal) {
      if (!Array.isArray(journal)) throw new Error('Invalid publication journal');
      const existing = journal.filter(item => item.generated === generated);
      if (existing.some(item => item.slot !== slot || item.published !== published ||
        item.recipients !== recipients || item.manifest !== row.manifest)) throw new Error('Conflicting publication event');
      if (!existing.length) journal.push(row);
      return journal;
    },
  });
}
