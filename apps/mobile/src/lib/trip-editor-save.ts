import type { TripRepository } from '@paddletoday/api-client';
import type { TripPlan } from '@paddletoday/api-contract';
import { saveGuestTripForSignIn } from './guest-trip-plans';
import { trackAppEvent } from './observability';

interface EditorSave {
  repo: TripRepository | null;
  plan: TripPlan;
  editId: string;
  baseline?: TripPlan;
  signInTarget: string;
}

// Count the explicit local save once. Draft cleanup, navigation, import and
// queued sync are separate operations and cannot change that outcome.
export async function saveEditorPlan({ repo, plan, editId, baseline, signInTarget }: EditorSave) {
  const previous = editId ? baseline ?? repo?.getSnapshot().trips[editId] : undefined;
  let result: { id: string } | { canReturn: boolean };
  try {
    result = repo
      ? { id: await repo.savePlan(plan, editId || undefined, editId ? baseline : undefined) }
      : { canReturn: await saveGuestTripForSignIn(plan, signInTarget) };
  } catch (error) {
    trackAppEvent('trip_prepare_failed');
    throw error;
  }

  if ('canReturn' in result) {
    trackAppEvent('trip_guest_draft_saved');
  } else {
    trackAppEvent('trip_prepared');
    // Saving an edit to a dated plan need not mean a new date was chosen.
    if (plan.date && (!editId || (previous && plan.date !== previous.date))) trackAppEvent('decision_dated');
  }
  return result;
}
