// The durable per-window / crossing attempts still decide retries and recovery.
// This short lease only excludes overlapping provider handoffs. All routes in
// a nearby proposal must be acquired together, including lower-ranked routes.
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { alertsPrefix, alertsStorage } from './alerts';
import { mutateJson, type JsonStorage } from './blob-storage';

const minute = 60_000;
type Entry = { owner: string; until: number; routes: string[]; seal: string };
type Bucket = { claims: Entry[] };

function validBucket(value: unknown): value is Bucket {
  const rows = (value as Bucket | null)?.claims;
  return Array.isArray(rows) && rows.every(row => row && typeof row.owner === 'string' &&
    /^[0-9a-f-]{36}$/.test(row.owner) && Number.isSafeInteger(row.until) &&
    Array.isArray(row.routes) && row.routes.length > 0 &&
    row.routes.every(route => typeof route === 'string' && /^[0-9a-f]{64}$/.test(route)) &&
    typeof row.seal === 'string');
}

export type PushClaim = { current: () => Promise<boolean>; dispatchBy: number; release: () => Promise<void> };

export async function claimPushRoutes(destination: string | null, slugs: string[], now: Date): Promise<PushClaim | null> {
  const token = destination?.trim();
  const start = now.getTime();
  if (!token || !slugs.length || slugs.some(slug => !slug) || !Number.isSafeInteger(start)) {
    throw Error('Invalid push claim');
  }
  const storage = alertsStorage(validBucket);
  if (storage.kind !== 'blob' && process.env.NODE_ENV !== 'test') throw Error('Shared push storage required');
  const secret = process.env.ALERTS_SIGNING_SECRET?.trim() ||
    (storage.kind === 'local' ? 'local-push-claim-test' : null);
  if (!secret) throw Error('Push coordination key missing');

  // Keep raw destinations, subscription IDs and route names out of storage.
  // The shard stays stable during key rotation. Refuse incompatible rows before trusting expiry.
  const shard = createHash('sha256').update(token).digest('hex').slice(0, 2);
  const blobName = alertsPrefix() + '/push-coordination/' + shard + '.json';
  const mac = (fields: unknown[]) => createHmac('sha256', secret)
    .update(JSON.stringify(['push-coordination-v1', shard, ...fields])).digest('hex');
  const tag = (owner: string, slug: string) => mac(['route', owner, token, slug]);
  const seal = (entry: Omit<Entry, 'seal'>) => mac(['entry', entry.owner, entry.until, entry.routes]);
  const owner = randomUUID();
  const ids = [...new Set(slugs)];
  // Both Expo adapters bound the request to ten seconds. Leave a full minute
  // for that request and persistence after the last permitted dispatch.
  const dispatchBy = start + minute;
  const row = { owner, until: dispatchBy + minute, routes: ids.map(slug => tag(owner, slug)) };
  const entry = { ...row, seal: seal(row) };
  const owns = (bucket: Bucket) => bucket.claims.some(c => c.owner === owner && c.seal === entry.seal);
  const checked: JsonStorage = { ...storage, async readJsonWithEtag<T>(name: string) {
    const result = await storage.readJsonWithEtag<T>(name);
    if (result.value !== null && (!result.etag || !validBucket(result.value) ||
        result.value.claims.some(c => c.seal !== seal(c)))) {
      throw Error('Unverifiable push claims');
    }
    return result;
  } };
  const mutate = (change: (claims: Entry[]) => Entry[]) => mutateJson<Bucket>({
    storage: checked, blobName, initial: { claims: [] }, skipUnchanged: true,
    mutate: bucket => ({ claims: change(bucket.claims.filter(c => c.until > start)) }),
  });

  const committed = await mutate(active => {
    for (const existing of active) {
      const taken = new Set(existing.routes);
      if (ids.some(slug => taken.has(tag(existing.owner, slug)))) return active;
    }
    return [...active, entry];
  });
  // A conditional write may retry against a different winner. Only use the
  // committed result. Never let the losing callback release the winner.
  if (!owns(committed)) return null;
  return {
    dispatchBy,
    async current() {
      const { value } = await checked.readJsonWithEtag<Bucket>(blobName);
      return !!value && owns(value);
    },
    async release() {
      await mutate(active => active.filter(c => c.owner !== owner));
    },
  };
}
