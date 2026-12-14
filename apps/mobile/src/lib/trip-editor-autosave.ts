import type { TripRepository } from '@paddletoday/api-client';
import { parseEditorDraft, type EditorDraft } from './trip-editor-draft';
import { tripDeviceStorage } from './trip-device-storage';
import { subscribeTripSession, tripSession } from './trip-session';

export function editorDraftKey(owner: TripRepository | null) {
  return owner ? owner.storageKey + ':editor' : 'paddletoday:trip-guest-editor';
}

export type EditorRestore = { owner: TripRepository | null } & (
  | { status: 'ready'; draft: EditorDraft | null }
  | { status: 'unreadable'; draft: null }
);

// Only a missing key means the editor is empty. A failed read or a draft
// from an unsupported format must never authorize a replacement autosave.
export async function restoreEditorDraft(owner: TripRepository | null): Promise<EditorRestore> {
  try {
    const raw = await tripDeviceStorage.getItem(editorDraftKey(owner));
    if (raw === null) return { owner, status: 'ready', draft: null };
    const draft = parseEditorDraft(raw);
    if (draft) return { owner, status: 'ready', draft };
  } catch { /* Leave storage untouched for retry. */ }
  return { owner, status: 'unreadable', draft: null };
}

export function scheduleEditorDraft(owner: TripRepository | null, value: EditorDraft, onError: () => void) {
  const key = editorDraftKey(owner);
  let pending = true;
  const cancel = () => {
    pending = false;
    clearTimeout(timer);
    unsubscribe?.();
  };
  const flush = () => {
    if (!pending) return;
    cancel();
    // An account that signed out must never recreate its deleted editor.
    if (owner && owner !== tripSession()) return;
    void tripDeviceStorage.setItem(key, JSON.stringify(value)).catch(onError);
  };
  const timer = setTimeout(flush, 350);
  // A sign-in clears the guest UI before the debounce can finish. Save only
  // to the captured guest key, even if the repository has already loaded.
  const unsubscribe = owner ? undefined : subscribeTripSession(flush);
  return { cancel, flush };
}
