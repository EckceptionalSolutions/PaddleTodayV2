import { beforeEach, expect, it, vi } from 'vitest';
import { newTripPlan } from '@paddletoday/api-contract';

const storage = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: vi.fn(async (key: string) => values.get(key) ?? null),
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: vi.fn(async (key: string) => { values.delete(key); }),
  };
});
vi.mock('@react-native-async-storage/async-storage', () => ({ default: storage }));
vi.mock('expo-crypto', async () => ({ randomUUID: (await import('node:crypto')).randomUUID }));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
vi.mock('./api-base-url', () => ({ resolveApiBaseUrl: () => 'https://example.invalid' }));

const first = newTripPlan({ name: 'First river' });
const second = newTripPlan({ name: 'Second river' });
const legacy = 'paddletoday:trip-guest-draft';
const legacyId = 'legacy-trip-id-0001';
const user = (uid: string) => ({ uid, getIdToken: async () => { throw new Error('Unexpected network request'); } });
const app = () => import('./trip-session');
const plans = () => import('./guest-trip-plans');
beforeEach(() => {
  storage.values.clear();
  storage.getItem.mockReset();
  storage.removeItem.mockReset();
  vi.resetModules();
});

it('retains both plans across interrupted sign-in and relaunch', async () => {
  await (await plans()).queueGuestTrip(first);
  vi.resetModules();
  await (await plans()).queueGuestTrip(second);
  vi.resetModules();
  const repo = await (await app()).activateTripSession(user('one'));
  expect(Object.values(repo!.getSnapshot().trips).map(t => t.title).sort()).toEqual([first.title, second.title]);
  expect(repo!.getSnapshot().pending).toHaveLength(2);
});

it('serializes simultaneous saves from the two guest editors', async () => {
  const { queueGuestTrip } = await plans();
  await Promise.all([queueGuestTrip(first), queueGuestTrip(second)]);
  const repo = await (await app()).activateTripSession(user('one'));
  expect(repo!.getSnapshot().pending).toHaveLength(2);
});

it('preserves a pending plan from the old app when another is added', async () => {
  storage.values.set(legacy, JSON.stringify({ id: legacyId, plan: first }));
  await (await plans()).queueGuestTrip(second);
  const repo = await (await app()).activateTripSession(user('one'));
  expect(repo!.getSnapshot().trips[legacyId]?.title).toBe(first.title);
  expect(repo!.getSnapshot().pending).toHaveLength(2);
  expect(storage.values.has(legacy)).toBe(false);
});

async function interruptCleanup() {
  await (await plans()).queueGuestTrip(first);
  const session = await app();
  storage.removeItem.mockRejectedValueOnce(new Error('Interrupted cleanup'));
  await expect(session.activateTripSession(user('one'))).rejects.toThrow('Interrupted cleanup');
  const repo = session.tripSession()!;
  expect(repo.getSnapshot().pending).toHaveLength(1);
  return repo;
}

it('can retry a failed cleanup on a second activation without restarting the app', async () => {
  const repo = await interruptCleanup();
  const next = await (await app()).activateTripSession(user('one'));
  expect(next).toBe(repo);
  expect(next!.getSnapshot().pending).toHaveLength(1);
  expect(next!.getSnapshot().guestImports).toBeUndefined();
  expect(storage.values.size).toBe(1);
});

it('does not overwrite a later edit or enqueue an extra update when cleanup failed', async () => {
  const repo = await interruptCleanup();
  const id = Object.keys(repo.getSnapshot().trips)[0]!;
  await repo.savePlan({ ...first, title: 'Later edit' }, id);
  vi.resetModules();
  const resumed = await (await app()).activateTripSession(user('one'));
  expect(resumed!.getSnapshot().trips[id]!.title).toBe('Later edit');
  expect(resumed!.getSnapshot().pending).toHaveLength(2);
});

it('never reimports a guest plan after cleanup fails and a later deletion syncs', async () => {
  const repo = await interruptCleanup();
  const trip = Object.values(repo.getSnapshot().trips)[0]!;
  const mutate = vi.fn().mockResolvedValueOnce({ trip }).mockResolvedValueOnce({ trip: null });
  const list = vi.fn().mockResolvedValueOnce({ trips: [trip], logs: [] }).mockResolvedValueOnce({ trips: [], logs: [] });
  Object.assign(repo.client, { migrate: async () => ({ recovery: {} }), mutate, list });
  await repo.sync();
  await repo.command(trip.id, { type: 'delete' });
  await repo.sync();
  expect(mutate.mock.calls.map(call => call[1].command.type)).toEqual(['create', 'delete']);
  expect(Object.keys(repo.getSnapshot().trips)).toHaveLength(0);
  expect(repo.getSnapshot().pending).toHaveLength(0);
  expect(repo.getSnapshot().guestImports).toEqual([trip.id]);
  vi.resetModules();
  const resumed = await (await app()).activateTripSession(user('one'));
  expect(Object.keys(resumed!.getSnapshot().trips)).toEqual([]);
  expect(resumed!.getSnapshot().pending).toHaveLength(0);
  expect(resumed!.getSnapshot().guestImports).toBeUndefined();
});

it('keeps the interrupted import with the original account', async () => {
  await interruptCleanup();
  vi.resetModules();
  const other = await (await app()).activateTripSession(user('two'));
  expect(Object.keys(other!.getSnapshot().trips)).toEqual([]);
  expect(other!.getSnapshot().pending).toHaveLength(0);
  const original = await (await app()).activateTripSession(user('one'));
  expect(original!.getSnapshot().pending).toHaveLength(1);
});

it('imports a single saved plan once after a clean restart', async () => {
  await (await plans()).queueGuestTrip(first);
  await (await app()).activateTripSession(user('one'));
  vi.resetModules();
  const resumed = await (await app()).activateTripSession(user('one'));
  expect(resumed!.getSnapshot().pending).toHaveLength(1);
  expect(storage.values.size).toBe(1);
});

it('binds the legacy plan to the first account during a switch between read and save', async () => {
  storage.values.set(legacy, JSON.stringify({ id: legacyId, plan: first }));
  const session = await app();
  let resume!: () => void;
  let read!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  const reached = new Promise<void>(resolve => { read = resolve; });
  let held = false;
  storage.getItem.mockImplementation(async key => {
    const value = storage.values.get(key) ?? null;
    if (!held && key === legacy) {
      held = true;
      read();
      await gate;
    }
    return value;
  });
  const firstActivation = session.activateTripSession(user('one'));
  await reached;
  const secondActivation = session.activateTripSession(user('two'));
  resume();
  const [ended, other] = await Promise.all([firstActivation, secondActivation]);
  expect(ended).toBeNull();
  expect(other!.getSnapshot().pending).toHaveLength(0);
  const original = await session.activateTripSession(user('one'));
  expect(original!.getSnapshot().trips[legacyId]?.title).toBe(first.title);
  expect(original!.getSnapshot().pending).toHaveLength(1);
});

it('does not claim the legacy copy a second time after migration cleanup fails', async () => {
  storage.values.set(legacy, JSON.stringify({ id: legacyId, plan: first }));
  storage.removeItem.mockRejectedValueOnce(new Error('Interrupted migration'));
  await expect((await app()).activateTripSession(user('one'))).rejects.toThrow('Interrupted migration');
  vi.resetModules();
  const other = await (await app()).activateTripSession(user('two'));
  expect(other!.getSnapshot().pending).toHaveLength(0);
  const recovered = await (await app()).activateTripSession(user('one'));
  expect(recovered!.getSnapshot().pending).toHaveLength(1);
  expect(storage.values.has(legacy)).toBe(false);
});

it('clears interrupted account data on sign-out without deleting a later guest save', async () => {
  await interruptCleanup();
  await (await plans()).queueGuestTrip(second);
  const session = await app();
  await session.activateTripSession(null);
  expect([...storage.values.values()].join('')).not.toContain(first.title);
  const other = await session.activateTripSession(user('two'));
  expect(Object.values(other!.getSnapshot().trips).map(t => t.title)).toEqual([second.title]);
});

it('clears the leftover legacy copy on sign-out when migration cleanup failed', async () => {
  storage.values.set(legacy, JSON.stringify({ id: legacyId, plan: first }));
  storage.removeItem.mockRejectedValueOnce(new Error('Interrupted migration'));
  const session = await app();
  await expect(session.activateTripSession(user('one'))).rejects.toThrow('Interrupted migration');
  await session.activateTripSession(null);
  expect(storage.values.has(legacy)).toBe(false);
  const other = await session.activateTripSession(user('two'));
  expect(other!.getSnapshot().pending).toHaveLength(0);
  const original = await session.activateTripSession(user('one'));
  expect(original!.getSnapshot().trips[legacyId]?.title).toBe(first.title);
  expect(original!.getSnapshot().pending).toHaveLength(1);
});

it('keeps unreadable pending plans intact', async () => {
  const key = 'paddletoday:guest-trip-plans:v1';
  storage.values.set(key, '[{"id":"bad"}]');
  await expect((await plans()).queueGuestTrip(second)).rejects.toThrow('Nothing was replaced');
  expect(storage.values.get(key)).toBe('[{"id":"bad"}]');
});

it('purges the deleted account’s interrupted migration without erasing a new guest plan', async () => {
  storage.values.set(legacy, JSON.stringify({ id: legacyId, plan: first }));
  storage.removeItem.mockRejectedValueOnce(new Error('Interrupted migration'));
  const session = await app();
  await expect(session.activateTripSession(user('one'))).rejects.toThrow('Interrupted migration');
  const { clearClaimedGuestTrips, queueGuestTrip } = await plans();
  await queueGuestTrip(second);
  await clearClaimedGuestTrips('one');
  await session.activateTripSession(null);
  expect(storage.values.has(legacy)).toBe(false);
  expect([...storage.values.values()].join('')).not.toContain(first.title);
  const next = await session.activateTripSession(user('two'));
  expect(Object.values(next!.getSnapshot().trips).map(t => t.title)).toEqual([second.title]);
});

const queue = 'paddletoday:guest-trip-plans:v1';

it('retries an interrupted legacy import before a foreground sync, including overlapping retries', async () => {
  const session = await app();
  storage.values.set(legacy, JSON.stringify({ id: legacyId, plan: first }));
  storage.removeItem.mockRejectedValueOnce(new Error('Interrupted migration'));
  await expect(session.activateTripSession(user('one'))).rejects.toThrow('Interrupted migration');
  const repo = session.tripSession()!;
  expect(repo.getSnapshot().pending).toHaveLength(0);
  const seen: string[][] = [];
  vi.spyOn(repo, 'sync').mockImplementation(async () => { seen.push(Object.keys(repo.getSnapshot().trips)); });
  await Promise.all([session.syncTrips(), session.syncTrips()]);
  expect(seen[0]).toEqual([legacyId]);
  expect(repo.getSnapshot().pending).toHaveLength(1);
  expect(storage.values.has(legacy)).toBe(false);
  expect(storage.values.has(queue)).toBe(false);
});

it('recovers from a short guest queue outage without another auth event', async () => {
  await (await plans()).queueGuestTrip(first);
  const session = await app();
  let fail = true;
  storage.getItem.mockImplementation(async key => {
    if (key === queue && fail) throw Error('private-storage-error');
    return storage.values.get(key) ?? null;
  });
  await expect(session.activateTripSession(user('one'))).rejects.toThrow('private-storage-error');
  const repo = session.tripSession()!;
  const sync = vi.spyOn(repo, 'sync').mockResolvedValue(undefined);
  await expect(session.syncTrips()).rejects.toThrow('guest trip');
  expect(sync).toHaveBeenCalledTimes(1);
  expect(storage.values.has(queue)).toBe(true);
  fail = false;
  await session.syncTrips();
  expect(Object.values(repo.getSnapshot().trips).map(plan => plan.title)).toEqual([first.title]);
  expect(repo.getSnapshot().pending).toHaveLength(1);
});

it('keeps an existing trip edit when a sync retries cleanup', async () => {
  const repo = await interruptCleanup();
  const id = Object.keys(repo.getSnapshot().trips)[0]!;
  await repo.savePlan({ ...first, title: 'Later edit' }, id);
  vi.spyOn(repo, 'sync').mockResolvedValue(undefined);
  await (await app()).syncTrips();
  expect(repo.getSnapshot().trips[id]!.title).toBe('Later edit');
  expect(repo.getSnapshot().pending).toHaveLength(2);
  expect(storage.values.has(queue)).toBe(false);
});

it('stops an old retry when the account changes during recovery', async () => {
  const repo = await interruptCleanup();
  const session = await app();
  const sync = vi.spyOn(repo, 'sync').mockResolvedValue(undefined);
  let resume!: () => void;
  let read!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  const reached = new Promise<void>(resolve => { read = resolve; });
  storage.getItem.mockImplementationOnce(async key => {
    read();
    await gate;
    return storage.values.get(key) ?? null;
  });
  const retry = session.syncTrips('one');
  await Promise.race([reached, retry]);
  const other = session.activateTripSession(user('two'));
  resume();
  await expect(retry).rejects.toThrow('session');
  expect(sync).not.toHaveBeenCalled();
  expect((await other)!.getSnapshot().pending).toHaveLength(0);
  await expect(session.syncTrips('one')).rejects.toThrow('session');
});

it('recovers after a transient account load failure and never confirms a signed-out sync', async () => {
  await (await plans()).queueGuestTrip(first);
  const session = await app();
  await expect(session.syncTrips('one')).rejects.toThrow('session');
  storage.getItem.mockRejectedValueOnce(new Error('Device busy'));
  await expect(session.activateTripSession(user('one'))).rejects.toThrow('Device busy');
  expect(session.tripSession()).toBeNull();
  expect(session.hasPendingTrips()).toBe(true);
  const { TripRepository } = await import('@paddletoday/api-client');
  const sync = vi.spyOn(TripRepository.prototype, 'sync').mockResolvedValue(undefined);
  try {
    await session.syncTrips('one');
    expect(sync).toHaveBeenCalledTimes(1);
    expect(session.tripSession()!.getSnapshot().pending).toHaveLength(1);
  } finally { sync.mockRestore(); }
});

it('distinguishes a saved plan from a failed sign-in return and preserves separate identical plans', async () => {
  const { saveGuestTripForSignIn } = await plans();
  const set = vi.spyOn(storage, 'setItem');
  set.mockImplementation(async (key, value) => {
    if (key === 'paddletoday:trip-return') throw Error('Device busy');
    storage.values.set(key, value);
  });
  try {
    expect(await saveGuestTripForSignIn(first, '/trips?')).toBe(false);
    expect(JSON.parse(storage.values.get(queue)!)).toHaveLength(1);
  } finally { set.mockRestore(); }
  const target = '/trips?shared=opaque-reference';
  expect(await saveGuestTripForSignIn(first, target)).toBe(true);
  expect(storage.values.get('paddletoday:trip-return')).toBe(target);
  const repo = await (await app()).activateTripSession(user('one'));
  expect(Object.keys(repo!.getSnapshot().trips)).toHaveLength(2);
});

it('keeps the existing return destination if the guest save itself fails', async () => {
  storage.values.set(queue, '[{"id":"bad"}]');
  storage.values.set('paddletoday:trip-return', '/trips?shared=earlier');
  await expect((await plans()).saveGuestTripForSignIn(first, '/trips?')).rejects.toThrow('Nothing was replaced');
  expect(storage.values.get('paddletoday:trip-return')).toBe('/trips?shared=earlier');
});

it('imports and sends a restored guest create exactly once through the real repository', async () => {
  const session = await app();
  storage.values.set(legacy, JSON.stringify({ id: legacyId, plan: first }));
  storage.removeItem.mockRejectedValueOnce(new Error('Interrupted migration'));
  await expect(session.activateTripSession(user('one'))).rejects.toThrow('Interrupted migration');
  const repo = session.tripSession()!;
  const mutate = vi.fn(async () => ({ trip: repo.getSnapshot().trips[legacyId] }));
  Object.assign(repo.client, {
    migrate: async () => ({ recovery: {} }),
    mutate,
    list: async () => ({ trips: Object.values(repo.getSnapshot().trips), logs: [] }),
  });
  await Promise.all([session.syncTrips('one'), session.syncTrips()]);
  expect(mutate).toHaveBeenCalledTimes(1);
  expect(repo.getSnapshot().trips[legacyId]?.title).toBe(first.title);
  expect(session.hasPendingTrips()).toBe(false);
  vi.resetModules();
  const reopened = await (await app()).activateTripSession(user('one'));
  expect(Object.keys(reopened!.getSnapshot().trips)).toEqual([legacyId]);
  expect(reopened!.getSnapshot().pending).toHaveLength(0);
});

it('persists the final guest edit privately when sign-in starts during the debounce', async () => {
  const { scheduleEditorDraft, editorDraftKey } = await import('./trip-editor-autosave');
  const { tripDeviceStorage } = await import('./trip-device-storage');
  const { parseEditorDraft } = await import('./trip-editor-draft');
  const session = await app();
  const draft = { editing: second, editId: '', log: null, logId: '', logRevision: 0 };
  const fail = vi.fn();
  const previous = scheduleEditorDraft(null, { ...draft, editing: first }, fail);
  previous.cancel();
  const save = scheduleEditorDraft(null, draft, fail);
  const account = await session.activateTripSession(user('one'));
  expect(account).not.toBeNull();
  expect(parseEditorDraft((await tripDeviceStorage.getItem(editorDraftKey(null)))!)?.editing).toEqual(second);
  expect(await tripDeviceStorage.getItem(editorDraftKey(account!))).toBeNull();
  expect(account!.getSnapshot().pending).toHaveLength(0);
  await tripDeviceStorage.removeItem(editorDraftKey(null));
  save.flush();
  previous.flush();
  await session.activateTripSession(null);
  expect(await tripDeviceStorage.getItem(editorDraftKey(null))).toBeNull();
  expect(fail).not.toHaveBeenCalled();
});

it('never rewrites an account editor after sign-out or a cancelled guest draft on sign-in', async () => {
  const { scheduleEditorDraft, editorDraftKey } = await import('./trip-editor-autosave');
  const { tripDeviceStorage } = await import('./trip-device-storage');
  const session = await app();
  const draft = { editing: first, editId: '', log: null, logId: '', logRevision: 0 };
  const fail = vi.fn();
  scheduleEditorDraft(null, draft, fail).cancel();
  const account = await session.activateTripSession(user('one'));
  expect(account).not.toBeNull();
  const save = scheduleEditorDraft(account!, draft, fail);
  await session.activateTripSession(null);
  save.flush();
  expect(await tripDeviceStorage.getItem(editorDraftKey(account!))).toBeNull();
  expect(await tripDeviceStorage.getItem(editorDraftKey(null))).toBeNull();
  expect(fail).not.toHaveBeenCalled();
});

it('keeps guest edits made while a new account repository is still loading', async () => {
  const { scheduleEditorDraft, editorDraftKey } = await import('./trip-editor-autosave');
  const { tripDeviceStorage } = await import('./trip-device-storage');
  const session = await app();
  const loading = session.activateTripSession(user('one'));
  expect(session.tripSession()).toBeNull();
  const draft = { editing: first, editId: '', log: null, logId: '', logRevision: 0 };
  const fail = vi.fn();
  scheduleEditorDraft(null, draft, fail);
  const account = await loading;
  expect(account).not.toBeNull();
  expect(await tripDeviceStorage.getItem(editorDraftKey(null))).toBe(JSON.stringify(draft));
  expect(await tripDeviceStorage.getItem(editorDraftKey(account!))).toBeNull();
  expect(fail).not.toHaveBeenCalled();
});

it.each(['success', 'failure'])('waits for the first account editor write on sign-out (%s)', async result => {
  const { editorDraftKey, scheduleEditorDraft } = await import('./trip-editor-autosave');
  const { tripDeviceStorage } = await import('./trip-device-storage');
  const session = await app();
  const repo = (await session.activateTripSession(user('one')))!;
  const editor = editorDraftKey(repo);
  const other = editor.replace(':one:', ':two:');
  storage.values.set(other, 'other account editor');
  storage.values.set(editorDraftKey(null), 'guest editor');
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let started!: () => void;
  const writing = new Promise<void>(resolve => { started = resolve; });
  const set = vi.spyOn(storage, 'setItem').mockImplementation(async (key, value) => {
    if (key === editor) {
      started(); await gate;
      if (result === 'failure') throw new Error('Device full');
    }
    storage.values.set(key, value);
  });
  try {
    const draft = { editing: first, editId: '', log: null, logId: '', logRevision: 0 };
    const fail = vi.fn();
    scheduleEditorDraft(repo, draft, fail).flush();
    await writing;
    expect(storage.values.has(editor)).toBe(false);
    let completed = false;
    const logout = session.activateTripSession(null).then(() => { completed = true; });
    await new Promise(resolve => setTimeout(resolve, 0));
    const finishedWhileWriting = completed;
    release();
    await logout;
    expect(await tripDeviceStorage.getItem(editor)).toBeNull();
    expect(finishedWhileWriting).toBe(false);
    expect(fail).toHaveBeenCalledTimes(result === 'failure' ? 1 : 0);
    expect(storage.values.get(other)).toBe('other account editor');
    expect(storage.values.get(editorDraftKey(null))).toBe('guest editor');
  } finally { release(); set.mockRestore(); }
});

it('keeps an immediate sign-in from reopening data still being cleared for that account', async () => {
  const session = await app();
  const repo = (await session.activateTripSession(user('one')))!;
  const { editorDraftKey } = await import('./trip-editor-autosave');
  const editor = editorDraftKey(repo);
  storage.values.set(editor, 'previous session');
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let started!: () => void;
  const deleting = new Promise<void>(resolve => { started = resolve; });
  storage.removeItem.mockImplementationOnce(async key => {
    started(); await gate; storage.values.delete(key);
  });
  const logout = session.activateTripSession(null);
  await deleting;
  const login = session.activateTripSession(user('one'));
  await new Promise(resolve => setTimeout(resolve, 0));
  const openedEarly = session.tripSession() !== null;
  release();
  await logout;
  const current = await login;
  expect(openedEarly).toBe(false);
  expect(current?.uid).toBe('one');
  expect(storage.values.has(editor)).toBe(false);
});

it('rejects editor completions from a previous guest or account session', async () => {
  const session = await app();
  const guest = session.captureTripSession(null);
  expect(guest()).toBe(true);
  const repo = await session.activateTripSession(user('one'));
  const account = session.captureTripSession(repo);
  expect(guest()).toBe(false);
  expect(account()).toBe(true);
  await session.activateTripSession(null);
  expect(guest()).toBe(false);
  expect(account()).toBe(false);
  expect(session.captureTripSession(null)()).toBe(true);
  await session.activateTripSession(user('one'));
  expect(account()).toBe(false);
});

it('retains the previous guest draft and reports a failed write during sign-in', async () => {
  const { editorDraftKey, scheduleEditorDraft } = await import('./trip-editor-autosave');
  const { tripDeviceStorage } = await import('./trip-device-storage');
  const session = await app();
  const key = editorDraftKey(null);
  const draft = { editing: first, editId: '', log: null, logId: '', logRevision: 0 };
  await tripDeviceStorage.setItem(key, JSON.stringify(draft));
  const set = vi.spyOn(storage, 'setItem').mockImplementation(async (k, raw) => {
    if (k === key) throw new Error('Device full');
    storage.values.set(k, raw);
  });
  const fail = vi.fn();
  try {
    scheduleEditorDraft(null, { ...draft, editing: second }, fail);
    const repo = (await session.activateTripSession(user('one')))!;
    expect(await tripDeviceStorage.getItem(key)).toBe(JSON.stringify(draft));
    expect(await tripDeviceStorage.getItem(editorDraftKey(repo))).toBeNull();
    expect(fail).toHaveBeenCalledTimes(1);
  } finally { set.mockRestore(); }
});

it.each(['guest', 'account'])('keeps a failed %s editor read protected until retry', async kind => {
  const owner = kind === 'guest' ? null : await (await app()).activateTripSession(user('one'));
  const { editorDraftKey, restoreEditorDraft } = await import('./trip-editor-autosave');
  const key = editorDraftKey(owner);
  const saved = JSON.stringify({ editing: first });
  storage.values.set(key, saved);
  storage.getItem.mockRejectedValueOnce(new Error('Storage unavailable'));
  expect(await restoreEditorDraft(owner)).toEqual({ owner, status: 'unreadable', draft: null });
  expect(storage.values.get(key)).toBe(saved);
  const retry = await restoreEditorDraft(owner);
  expect(retry.status).toBe('ready');
  expect(retry.draft?.editing).toEqual(first);
  expect(storage.values.get(key)).toBe(saved);
});

it.each(['', '{', '{}', '{"editing":{"route":{}}}'])('distinguishes a damaged draft %j from an empty slot', async raw => {
  const { editorDraftKey, restoreEditorDraft } = await import('./trip-editor-autosave');
  const key = editorDraftKey(null);
  expect(await restoreEditorDraft(null)).toEqual({ owner: null, status: 'ready', draft: null });
  storage.values.set(key, raw);
  expect(await restoreEditorDraft(null)).toEqual({ owner: null, status: 'unreadable', draft: null });
  expect(storage.values.get(key)).toBe(raw);
});
