import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { isAccountSyncRequest, type AccountSyncRequest, type AccountSyncSnapshot } from '@paddletoday/api-contract';
import type { TripDraft, TripDraftTarget } from './trip-drafts';

// Keep the actual draft sessions, account namespace migration and backup logic.
// Only the device, sign-in provider and account API are fixtures.
const values = vi.hoisted(() => new Map<string, string>());
const storage = vi.hoisted(() => ({
  getItem: async (key: string) => values.get(key) ?? null,
  setItem: vi.fn(async (key: string, value: string) => { values.set(key, value); }),
  removeItem: async (key: string) => { values.delete(key); },
  getAllKeys: async () => [...values.keys()],
  multiSet: async (rows: [string, string][]) => { for (const [key, value] of rows) values.set(key, value); },
  multiRemove: async (keys: string[]) => { for (const key of keys) values.delete(key); },
  multiGet: async (keys: string[]) => keys.map(key => [key, values.get(key) ?? null] as const),
}));
const api = vi.hoisted(() => ({ getAccountSync: vi.fn(), applyAccountSync: vi.fn() }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: storage }));
vi.mock('react-native', () => ({ AppState: { currentState: 'active' }, Platform: { OS: 'android' } }));
vi.mock('./account-storage-events', () => ({ notifySavedRoutesChanged: vi.fn() }));
vi.mock('../api/client', () => ({ apiClient: api }));
vi.mock('expo-crypto', async () => {
  const crypto = await import('node:crypto');
  return {
    randomUUID: crypto.randomUUID, CryptoDigestAlgorithm: { SHA256: 'sha256' },
    digestStringAsync: async (algorithm: string, value: string) => crypto.createHash(algorithm).update(value).digest('hex'),
  };
});

const target = { routeSlug: 'sample-river', putInId: 'upstream', takeOutId: 'downstream' };
const blank = { launch: '2030-01-01 09:00', expected: '2030-01-01 12:00', checkIn: '', boat: '', vehicle: '', note: '', groupSize: '' };
const uid = 'fixture-account';
const identity = (t: TripDraftTarget) => JSON.stringify([t.routeSlug, t.putInId, t.takeOutId]);
let server: AccountSyncSnapshot;
let operations: string[];

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  values.clear();
  storage.setItem.mockReset();
  server = { version: 1, epoch: 1, revision: 0, updatedAt: null, routes: [], drafts: [], receipts: [], entityRevisions: { routes: {}, drafts: {} } };
  operations = [];
  api.getAccountSync.mockReset().mockImplementation(async () => ({ snapshot: structuredClone(server) }));
  api.applyAccountSync.mockReset().mockImplementation(async (_token: string, body: AccountSyncRequest) => {
    expect(isAccountSyncRequest(body)).toBe(true);
    const receipts = body.operations.map(op => {
      if (op.type !== 'put-draft' && op.type !== 'delete-draft') throw new Error('Unexpected operation');
      operations.push(op.type);
      const key = identity(op.type === 'put-draft' ? op.value.target : op.target);
      server.drafts = server.drafts.filter(row => identity(row.target) !== key);
      if (op.type === 'put-draft') server.drafts.push(op.value);
      server.entityRevisions.drafts[key] = ++server.revision;
      return { operationId: op.operationId, status: 'applied', revision: server.revision, entity: op.type === 'put-draft' ? op.value : null };
    });
    return { snapshot: structuredClone(server), receipts };
  });
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

async function save(patch: Partial<TripDraft>, route = target) {
  const { createTripDraftSession } = await import('./trip-drafts');
  const session = createTripDraftSession(storage, route, blank);
  expect(await session.load()).toBe(true);
  session.update(patch);
  expect(await session.save()).toBe(true);
  await vi.dynamicImportSettled();
}

async function sync() {
  const backup = await import('./account-backup');
  backup.registerAccountBackupAuthProvider(() => ({ uid, getIdToken: async () => 'fixture' }));
  return backup.syncAccountBackup('fixture', uid);
}

async function relaunch() {
  vi.clearAllTimers();
  vi.resetModules();
  const { listTripDrafts } = await import('./trip-drafts');
  const read = await listTripDrafts(storage);
  expect(read.unreadable).toBe(0);
  return read.records;
}

it.each([['boat', 121], ['vehicle', 121], ['note', 2001]] as const)(
  'retains an oversized guest %s through offline sign-in, relaunch and a successful backup of another plan', async (field, length) => {
    const detail = 'x'.repeat(length);
    await save({ [field]: detail });
    await save({ boat: 'v'.repeat(120) }, { ...target, routeSlug: 'other-river' });
    api.getAccountSync.mockRejectedValueOnce(new Error('offline'));
    await expect(sync()).rejects.toThrow('offline');
    expect(await relaunch()).toHaveLength(2);
    const summary = await sync();
    const reopened = await relaunch();
    expect(reopened.find(row => row.target.routeSlug === target.routeSlug)?.draft[field]).toBe(detail);
    expect(server.drafts.map(row => row.target.routeSlug)).toEqual(['other-river']);
    expect(summary).toMatchObject({ pending: true, lastSyncedAt: null, localOnlyDrafts: 1 });
    expect(await (await import('./account-backup')).hasPendingAccountBackup(uid)).toBe(true);
    expect([...values.keys()].some(key => key.endsWith('acknowledged-at'))).toBe(false);
    await save({ [field]: 'shorter' });
    expect((await sync()).pending).toBe(false);
    expect(server.drafts).toHaveLength(2);
    expect(await (await import('./account-backup')).hasPendingAccountBackup(uid)).toBe(false);
    expect([...values.keys()].some(key => key.endsWith('acknowledged-at'))).toBe(true);
  });

it('preserves meeting details and the organizer tally in draft backup across a restart', async () => {
  const crew = { groupSize: '3', driver: 'Jo', confirmed: '2', meeting: 'Park', leadMinutes: '15' };
  await save(crew);
  expect((await sync()).pending).toBe(false);
  expect(server.drafts[0]?.draft).toMatchObject(crew);
  expect((await relaunch())[0]?.draft).toMatchObject(crew);
});

it('uploads the latest offline edit instead of retrying a stale put and reporting success', async () => {
  await save({ boat: 'old' });
  api.applyAccountSync.mockRejectedValueOnce(new Error('offline'));
  await expect(sync()).rejects.toThrow('offline');
  await relaunch();
  await save({ boat: 'new gear' });
  await relaunch();
  expect((await sync()).pending).toBe(false);
  expect(server.drafts[0]?.draft.boat).toBe('new gear');
  expect((await relaunch())[0]?.draft.boat).toBe('new gear');
});

it('keeps all confirmed batches out of the retry queue across relaunch', async () => {
  for (let i = 0; i < 11; i++) await save({ boat: 'canoe' }, { ...target, routeSlug: 'sample-' + i });
  expect((await sync()).pending).toBe(false);
  expect(server.drafts).toHaveLength(11);
  expect(await relaunch()).toHaveLength(11);
  await sync();
  expect(operations).toHaveLength(11);
});

it('never interprets an over-limit offline edit as a request to delete the synced draft', async () => {
  await save({ boat: 'short' });
  const previous = await sync();
  await relaunch();
  const edited = 'x'.repeat(121);
  await save({ boat: edited });
  await relaunch();
  const summary = await sync();
  expect(operations).toEqual(['put-draft']);
  expect(summary).toMatchObject({ pending: true, lastSyncedAt: previous.lastSyncedAt });
  expect(server.drafts[0]?.draft.boat).toBe('short');
  expect((await relaunch())[0]?.draft.boat).toBe(edited);
});

function duringSnapshotWrite(action: () => Promise<void>) {
  let ran = false;
  storage.setItem.mockImplementation(async (key, value) => {
    values.set(key, value);
    if (key === 'paddletoday:saved-rivers' && !ran) {
      ran = true;
      await action();
    }
  });
  return () => expect(ran).toBe(true);
}

it.each(['new', 'edited', 'remote change', 'remote deletion'] as const)(
  'preserves a late device save after the last list read (%s)', async scenario => {
    if (scenario !== 'new') await save({ boat: 'old' });
    await sync();
    await relaunch();
    if (scenario === 'remote change' || scenario === 'remote deletion') {
      if (scenario === 'remote change') server.drafts[0]!.draft.boat = 'other phone';
      else server.drafts = [];
      server.entityRevisions.drafts[identity(target)] = ++server.revision;
    }
    const check = duringSnapshotWrite(() => save({ boat: 'new gear' }));
    const result = await sync();
    check();
    expect((await relaunch())[0]?.draft.boat).toBe('new gear');
    expect(result.pending).toBe(true);
    expect(await (await import('./account-backup')).hasPendingAccountBackup(uid)).toBe(true);
    const retried = await sync();
    if (scenario === 'remote change' || scenario === 'remote deletion') {
      expect(retried.conflicts).toBe(1);
      const [conflict] = await (await import('./account-backup')).listAccountConflicts(uid);
      expect(conflict?.local).toMatchObject({ draft: { boat: 'new gear' } });
      if (scenario === 'remote change') expect(conflict?.cloud).toMatchObject({ draft: { boat: 'other phone' } });
      else expect(conflict?.cloud).toBeNull();
      expect(operations).toEqual(['put-draft']);
    } else {
      expect(server.drafts[0]?.draft.boat).toBe('new gear');
    }
  });

it('still applies remote updates and removals and sends a deliberate local deletion', async () => {
  await save({ boat: 'old' });
  await sync();
  server.drafts[0]!.draft.boat = 'updated';
  server.entityRevisions.drafts[identity(target)] = ++server.revision;
  await sync();
  expect((await relaunch())[0]?.draft.boat).toBe('updated');
  server.drafts = [];
  server.entityRevisions.drafts[identity(target)] = ++server.revision;
  await sync();
  expect(await relaunch()).toEqual([]);
  await save({ boat: 'recreated' });
  await sync();
  await (await import('./trip-drafts')).removeTripDraft(storage, target);
  await vi.dynamicImportSettled();
  await relaunch();
  await sync();
  expect(operations).toEqual(['put-draft', 'put-draft', 'delete-draft']);
  expect(await relaunch()).toEqual([]);
});

it('does not replay a queued deletion over an offline draft that was saved again', async () => {
  await save({ boat: 'old' });
  await sync();
  await (await import('./trip-drafts')).removeTripDraft(storage, target);
  await vi.dynamicImportSettled();
  api.applyAccountSync.mockRejectedValueOnce(new Error('offline'));
  await expect(sync()).rejects.toThrow('offline');
  await relaunch();
  await save({ boat: 'x'.repeat(121) });
  await relaunch();
  const summary = await sync();
  expect(operations).toEqual(['put-draft']);
  expect(server.drafts[0]?.draft.boat).toBe('old');
  expect(summary.pending).toBe(true);
  expect((await relaunch())[0]?.draft.boat).toHaveLength(121);
});
