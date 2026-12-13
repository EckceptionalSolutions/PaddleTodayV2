import type { TripRepository } from '@paddletoday/api-client';
import type { EditorDraft } from './trip-editor-draft';
import { tripDeviceStorage } from './trip-device-storage';
import { subscribeTripSession, tripSession } from './trip-session';

export function editorDraftKey(owner: TripRepository | null) {
  return owner ? owner.storageKey + ':editor' : 'paddletoday:trip-guest-editor';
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
