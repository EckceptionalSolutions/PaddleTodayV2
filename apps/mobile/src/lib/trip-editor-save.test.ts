import { randomUUID } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
import { createTripsClient, TripRepository } from '@paddletoday/api-client';
import { newTripPlan } from '@paddletoday/api-contract';
import { importGuestTrips } from './guest-trip-plans';
import { saveEditorPlan } from './trip-editor-save';

const { events, hint, storage } = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    events: vi.fn(), hint: vi.fn(async () => {}),
    storage: {
      values,
      async getItem(key: string) { return values.get(key) ?? null; },
      setItem: vi.fn(async (key: string, value: string) => { values.set(key, value); }),
      async removeItem(key: string) { values.delete(key); },
    },
  };
});
vi.mock('./observability', () => ({ trackAppEvent: events }));
vi.mock('./trip-device-storage', () => ({ tripDeviceStorage: storage }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { setItem: hint } }));
vi.mock('expo-crypto', async () => ({ randomUUID: (await import('node:crypto')).randomUUID }));

const plan = { ...newTripPlan({ name: 'Private route' }), date: '2030-06-15' };
const editor = { plan, editId: '', signInTarget: '/trips?' };
let account: TripRepository;
beforeEach(async () => {
  storage.values.clear();
  vi.clearAllMocks();
  const client = createTripsClient('https://example.invalid', async () => { throw Error('Offline'); });
  account = new TripRepository('test', client, storage, randomUUID);
  await account.load();
});

it.each([true, false])('counts the retained guest plan once across import and retry (return hint saved: %s)', async canReturn => {
  if (!canReturn) hint.mockRejectedValueOnce(Error('No return hint'));
  expect(await saveEditorPlan({ ...editor, repo: null })).toEqual({ canReturn });
  await importGuestTrips(account, () => true);
  await importGuestTrips(account, () => true);
  expect(account.getSnapshot().pending).toHaveLength(1);
  expect(events.mock.calls).toEqual([['trip_guest_draft_saved']]);
});

it.each([true, false])('reports a rejected write and a successful retry separately (guest: %s)', async guest => {
  storage.setItem.mockRejectedValueOnce(Error('Private storage error'));
  const input = { ...editor, repo: guest ? null : account };
  await expect(saveEditorPlan(input)).rejects.toThrow('Private storage error');
  expect(storage.values.size).toBe(0);
  expect(hint).not.toHaveBeenCalled();
  await saveEditorPlan(input);
  expect(events.mock.calls).toEqual(guest
    ? [['trip_prepare_failed'], ['trip_guest_draft_saved']]
    : [['trip_prepare_failed'], ['trip_prepared'], ['decision_dated']]);
});

it('counts explicit plan saves and only new or changed nonempty dates, without event properties', async () => {
  const initial = { ...plan, date: '' };
  const saved = await saveEditorPlan({ ...editor, repo: account, plan: initial });
  if (!('id' in saved)) throw Error('Expected a member save');
  const edit = { ...editor, repo: account, editId: saved.id };
  await saveEditorPlan({ ...edit, baseline: initial });
  await saveEditorPlan({ ...edit, baseline: plan, plan: { ...plan, title: 'Private edit' } });
  // A restored editor may lack its original baseline. Compare to the saved plan.
  await saveEditorPlan({ ...edit, plan: { ...plan, title: 'Restored edit' } });
  await saveEditorPlan({ ...edit, plan: { ...plan, date: '2030-06-16' } });
  await saveEditorPlan({ ...edit, plan: initial });
  await expect(account.sync()).rejects.toThrow('Offline');
  expect(account.getSnapshot().pending).toHaveLength(6);
  expect(events.mock.calls).toEqual([
    ['trip_prepared'], ['trip_prepared'], ['decision_dated'], ['trip_prepared'],
    ['trip_prepared'], ['trip_prepared'], ['decision_dated'], ['trip_prepared'],
  ]);
});
