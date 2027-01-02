import { isRecord, parseJson } from './storage';

export interface TripDraft {
  launch: string;
  expected: string;
  checkIn: string;
  groupSize: string;
  boat: string;
  vehicle: string;
  meeting?: string;
  leadMinutes?: string;
  driver?: string;
  confirmed?: string;
  note: string;
}

export interface TripDraftTarget {
  routeSlug: string;
  putInId: string | null;
  takeOutId: string | null;
  routeName?: string;
  putInName?: string;
  takeOutName?: string;
  landingCoordinates?: string;
}

export interface TripDraftRecord { target: TripDraftTarget; draft: TripDraft; savedAt: string }

export interface DraftStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

type DraftListStorage = DraftStorage & {
  getAllKeys: () => Promise<readonly string[]>;
  multiGet?: (keys: string[]) => Promise<readonly (readonly [string, string | null])[]>;
};
const pendingLists = new WeakMap<DraftStorage, Promise<{ records: TripDraftRecord[]; unreadable: number }>>();
const writes = new WeakMap<DraftStorage, Map<string, Promise<void>>>();
const originalFields = ['launch', 'expected', 'checkIn', 'groupSize', 'boat', 'vehicle', 'note'] as const;
const groupFields = ['meeting', 'leadMinutes', 'driver', 'confirmed'] as const;
export const fields: ReadonlyArray<keyof TripDraft> = [...originalFields, ...groupFields];
const draftPrefix = 'paddletoday:trip-draft:v1:';

export function tripDraftKey(target: TripDraftTarget) {
  return `${draftPrefix}${JSON.stringify([target.routeSlug, target.putInId, target.takeOutId])}`;
}

export function parseTripDraftRecord(raw: string | null): TripDraftRecord | null {
  const record = parseJson(raw);
  if (!isRecord(record) || record.version !== 1 || !isRecord(record.target) || !isRecord(record.draft)
    || typeof record.target.routeSlug !== 'string' || !record.target.routeSlug
    || !(record.target.putInId === null || typeof record.target.putInId === 'string')
    || !(record.target.takeOutId === null || typeof record.target.takeOutId === 'string')
    || typeof record.savedAt !== 'string' || !Number.isFinite(Date.parse(record.savedAt))) return null;
  const draft = record.draft;
  if (!originalFields.every(field => typeof draft[field] === 'string')
    || groupFields.some(field => draft[field] !== undefined && typeof draft[field] !== 'string')) return null;
  return {
    target: { routeSlug: record.target.routeSlug, putInId: record.target.putInId, takeOutId: record.target.takeOutId,
      routeName: typeof record.target.routeName === 'string' ? record.target.routeName : undefined,
      putInName: typeof record.target.putInName === 'string' ? record.target.putInName : undefined,
      landingCoordinates: typeof record.target.landingCoordinates === 'string' ? record.target.landingCoordinates : undefined,
      takeOutName: typeof record.target.takeOutName === 'string' ? record.target.takeOutName : undefined },
    draft: Object.fromEntries(fields.filter(field => draft[field] !== undefined).map(field => [field, draft[field]])) as unknown as TripDraft,
    savedAt: record.savedAt,
  };
}

function writeQueue(storage: DraftStorage) {
  let queue = writes.get(storage);
  if (!queue) { queue = new Map(); writes.set(storage, queue); }
  return queue;
}

export function pendingDraftWrite(storage: DraftStorage, key: string) {
  return writeQueue(storage).get(key)?.catch(() => {});
}

export function enqueueWrite(storage: DraftStorage, key: string, operation: () => Promise<void>) {
  pendingLists.delete(storage);
  const queue = writeQueue(storage);
  const request = (queue.get(key) ?? Promise.resolve()).catch(() => {}).then(operation);
  queue.set(key, request);
  void request.finally(() => { if (queue.get(key) === request) queue.delete(key); }).catch(() => {});
  return request;
}

export function listTripDrafts(storage: DraftListStorage) {
  const pending = pendingLists.get(storage);
  if (pending) return pending;
  const request = readTripDrafts(storage).finally(() => {
    if (pendingLists.get(storage) === request) pendingLists.delete(storage);
  });
  pendingLists.set(storage, request);
  return request;
}

async function readTripDrafts(storage: DraftListStorage) {
  await Promise.all([...writeQueue(storage).values()].map(request => request.catch(() => {})));
  const keys = (await storage.getAllKeys()).filter(key => key.startsWith(draftPrefix));
  const records: TripDraftRecord[] = [];
  let unreadable = 0;
  function add(key: string, raw: string | null) {
    if (raw === null) return; // A concurrent removal is not a damaged record.
    const record = parseTripDraftRecord(raw);
    if (record && tripDraftKey(record.target) === key) records.push(record);
    else unreadable++;
  }
  let batch: readonly (readonly [string, string | null])[] | undefined;
  if (keys.length && storage.multiGet) {
    try { batch = await storage.multiGet(keys); }
    catch { /* Recover readable records individually if the batch fails. */ }
  }
  if (batch) {
    for (const [key, raw] of batch) add(key, raw);
  } else {
    await Promise.all(keys.map(async key => {
      try { add(key, await storage.getItem(key)); }
      catch { unreadable++; }
    }));
  }
  records.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
  return { records, unreadable };
}

// Compare inside the same per-key queue as autosave and explicit removal.
// A changed or unreadable record belongs to the device until the next backup.
export async function applyTripDraftBackup(
  storage: DraftStorage & { removeItem: (key: string) => Promise<void> },
  key: string, observed: TripDraftRecord | undefined, replacement: TripDraftRecord | undefined,
): Promise<{ applied: boolean; current: TripDraftRecord | null }> {
  let applied = false;
  let current: TripDraftRecord | null = null;
  await enqueueWrite(storage, key, async () => {
    const raw = await storage.getItem(key);
    current = parseTripDraftRecord(raw);
    if (raw !== null && (!current || tripDraftKey(current.target) !== key)) {
      throw new Error('A trip draft could not be read. It has not been replaced.');
    }
    if (JSON.stringify(current) !== JSON.stringify(observed ?? null)) return;
    if (replacement) await storage.setItem(key, JSON.stringify({ version: 1, ...replacement }));
    else await storage.removeItem(key);
    applied = true;
  });
  return { applied, current };
}
