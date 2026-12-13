import { BlobPreconditionError, withJsonStorageLock, type JsonStorage } from './blob-storage';
import { mapWithConcurrency } from './async-concurrency';

type Stamped = { generatedAt: string };
type Prior = { etag: string; generatedAt: string } | null;

async function readPrior(storage: JsonStorage, name: string): Promise<Prior> {
  if (storage.readBlobVersion) {
    const prior = await storage.readBlobVersion(name);
    if (!prior) return null;
    if (!prior.etag) throw new Error('Missing snapshot version');
    if (prior.generatedAt !== null) return { etag: prior.etag, generatedAt: prior.generatedAt };
  }
  // Older blobs and local fixtures have no metadata. Use the ETag from
  // the same read as the timestamp, even if it changed since HEAD.
  const { value, etag } = await storage.readJsonWithEtag<Stamped>(name);
  if (!value && !etag) return null;
  if (!value || !etag) throw new Error('Missing snapshot version');
  return { etag, generatedAt: value.generatedAt };
}

// The summary check avoids starting obsolete work. Each reused key needs
// its own write condition because a worker can be paused after any read.
export async function prepareSnapshotWriter(storage: JsonStorage, summaryName: string, generatedAt: string) {
  const generation = Date.parse(generatedAt);
  if (!Number.isFinite(generation)) throw new Error('Invalid snapshot generation');
  function check(previous: Prior) {
    if (previous && !(Date.parse(previous.generatedAt) < generation)) {
      throw new Error('Snapshot generation is obsolete, ambiguous or already published');
    }
    return previous;
  }
  const summary = check(await readPrior(storage, summaryName));
  async function write(name: string, value: Stamped) {
    if (value.generatedAt !== generatedAt) throw new Error('Mixed snapshot generation');
    for (let attempt = 0; ; attempt++) {
      const prior = name === summaryName && attempt === 0 ? summary : check(await readPrior(storage, name));
      try {
        await storage.writeJson(name, value, {
          generatedAt, ...(prior ? { ifMatch: prior.etag } : { ifNoneMatch: '*' }),
        });
        return;
      } catch (error) {
        if (!(error instanceof BlobPreconditionError) || attempt >= 3) throw error;
        // Reread on contention. Never assume an equal generation is ours,
        // even if a previous PUT might have succeeded before a lost response.
      }
    }
  }
  return (name: string, value: Stamped) => storage.kind === 'local'
    ? withJsonStorageLock('local:' + name, () => write(name, value))
    : write(name, value);
}

export async function publishDetails(
  routes: { name: string; payload: Stamped }[], concurrency: number,
  write: (name: string, value: Stamped) => Promise<void>,
) {
  // Do not report a failure while sibling workers can still issue writes.
  let failure: { error: unknown } | undefined;
  await mapWithConcurrency(routes, concurrency, async ({ name, payload }) => {
    if (failure) return;
    try { await write(name, payload); }
    catch (error) { failure ??= { error }; }
  });
  if (failure) throw failure.error;
}
