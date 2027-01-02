import { enqueueWrite, fields, parseTripDraftRecord, pendingDraftWrite, tripDraftKey,
  type DraftStorage, type TripDraft, type TripDraftTarget } from './trip-draft-storage';

export { applyTripDraftBackup, listTripDrafts, parseTripDraftRecord, tripDraftKey,
  type TripDraft, type TripDraftRecord, type TripDraftTarget } from './trip-draft-storage';

export interface TripDraftState {
  phase: 'loading' | 'ready' | 'load-error';
  draft: TripDraft;
  dirty: boolean;
  saving: boolean;
  saveError: boolean;
  savedAt: string | null;
}

function requestDraftBackup() {
  void import('./account-backup').then(({ requestAccountBackup }) => requestAccountBackup()).catch(() => {});
}

export function removeTripDraft(storage: DraftStorage & { removeItem: (key: string) => Promise<void> }, target: TripDraftTarget) {
  const key = tripDraftKey(target);
  return enqueueWrite(storage, key, () => storage.removeItem(key)).then(() => {
    requestDraftBackup();
  });
}

// A session owns one route/access pair. Old saves cannot overwrite a newly opened
// session's newer edit, and loading waits for a closing session's pending write.
export function createTripDraftSession(storage: DraftStorage, target: TripDraftTarget, defaults: TripDraft) {
  const key = tripDraftKey(target);
  let state: TripDraftState = { phase: 'loading', draft: { ...defaults }, dirty: false, saving: false, saveError: false, savedAt: null };
  let restored = false;
  let revision = 0;
  let loadRequest: Promise<boolean> | null = null;
  const pending = new Map<number, Promise<boolean>>();
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<TripDraftState>) => {
    state = { ...state, ...patch };
    listeners.forEach(listener => listener());
  };

  function load() {
    if (state.phase === 'ready') return Promise.resolve(true);
    if (loadRequest) return loadRequest;
    publish({ phase: 'loading' });
    loadRequest = (async () => {
      try {
        await pendingDraftWrite(storage, key);
        const raw = await storage.getItem(key);
        if (raw === null) { publish({ phase: 'ready' }); return true; }
        const record = parseTripDraftRecord(raw);
        if (!record || tripDraftKey(record.target) !== key) {
          throw new Error('Unreadable trip draft');
        }
        restored = true;
        publish({ phase: 'ready', draft: record.draft, savedAt: record.savedAt });
        return true;
      } catch {
        // A failed read never grants permission to overwrite a stored draft.
        publish({ phase: 'load-error' });
        return false;
      } finally { loadRequest = null; }
    })();
    return loadRequest;
  }

  function update(patch: Partial<TripDraft>) {
    if (state.phase !== 'ready') return;
    const next = { ...state.draft, ...patch };
    if (fields.every(field => next[field] === state.draft[field])) return;
    // An organizer's manual count applies only to the agreed plan.
    if (state.draft.confirmed && fields.some(field => field !== 'confirmed' && next[field] !== state.draft[field])) {
      next.confirmed = '';
    }
    revision += 1;
    publish({ draft: next, dirty: true, saveError: false });
  }

  function save(createIfMissing = false) {
    if (state.phase !== 'ready') return Promise.resolve(false);
    if (!state.dirty && (!createIfMissing || state.savedAt)) return Promise.resolve(true);
    const savedRevision = revision;
    const existing = pending.get(savedRevision);
    if (existing) return existing;
    const savedAt = new Date().toISOString();
    const value = JSON.stringify({ version: 1, target, draft: state.draft, savedAt });
    publish({ saving: true, saveError: false });
    const request = enqueueWrite(storage, key, () => storage.setItem(key, value)).then(() => {
      requestDraftBackup();
      if (revision === savedRevision) publish({ dirty: false, savedAt, saveError: false });
      return true;
    }, () => {
      if (revision === savedRevision) publish({ saveError: true });
      return false;
    }).finally(() => {
      pending.delete(savedRevision);
      publish({ saving: pending.size > 0 });
    });
    pending.set(savedRevision, request);
    return request;
  }

  return {
    key, load, update, save,
    get restored() { return restored; },
    getSnapshot: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    // Only call after an explicit "Start fresh" choice. This also provides a
    // recovery path for a malformed record without silently deleting it on read.
    startFresh(draft: TripDraft) {
      restored = false;
      revision += 1;
      publish({ phase: 'ready', draft: { ...draft }, dirty: true, saveError: false, savedAt: null });
    },
    discardUnsaved() {
      if (state.saving) return;
      revision += 1;
      publish({ dirty: false, saveError: false });
    },
  };
}
