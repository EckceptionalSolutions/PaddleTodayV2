import { describe, it, expect, vi } from 'vitest';
import { TripRepository, tripJoinFailure, type TripLocalStorage } from './trip-repository';
import { TripApiError, type TripsClient } from './trips';
import { newTripPlan, type Trip } from '@paddletoday/api-contract';

function fixture() {
  const values = new Map<string, string>(); let counter = 0;
  const storage: TripLocalStorage = { async getItem(k) { return values.get(k) ?? null; }, async setItem(k, v) { values.set(k, v); }, async removeItem(k) { values.delete(k); } };
  const remote: Record<string, Trip> = {};
  const api = {
    migrate: vi.fn(async () => ({ migrated: true, recovery: {} })),
    list: vi.fn(async () => ({ trips: Object.values(remote), logs: [], nextCursor: null })),
    mutate: vi.fn(async (id, op) => {
      const plan = op.command.plan;
      remote[id] = { ...plan, id, ownerUid: 'alice', revision: (remote[id]?.revision ?? 0) + 1, status: 'planned', members: [], shuttle: [], activity: [], updatedAt: '', updatedBy: 'alice' };
      return { trip: remote[id] };
    }),
    uploadPhoto: vi.fn(async () => ({ log: null })),
  } as unknown as TripsClient;
  const make = () => new TripRepository('alice', api, storage, () => `operation-id-${String(++counter).padStart(10, '0')}`);
  return { make, values, storage, api, remote };
}
describe('joining a shared trip', () => {
  const id = 'shared-trip-1234567890';
  const old = { type: 'join', token: 'a'.repeat(64) } as const;
  const replacement = { type: 'join', token: 'b'.repeat(64) } as const;
  const joined: Trip = {
    ...newTripPlan({ name: 'River' }), id, ownerUid: 'bob', revision: 3, status: 'planned',
    members: [{ uid: 'alice', name: 'Alice', role: 'participant', rsvp: 'maybe' }],
    updatedAt: '', updatedBy: 'alice', shuttle: [], activity: [],
  };
  it('never saves or replays an offline join and accepts a fresh link after revocation', async () => {
    const f = fixture(), first = f.make();
    await first.load();
    const save = vi.spyOn(f.storage, 'setItem');
    const revoked = new TripApiError(404, 'link_unavailable', 'Revoked');
    vi.mocked(f.api.mutate).mockRejectedValueOnce(new Error('Offline')).mockRejectedValueOnce(revoked).mockResolvedValueOnce({ trip: joined });
    await expect(first.command(id, old)).rejects.toThrow('Offline');
    expect(first.getSnapshot().pending).toEqual([]);
    first.dispose();
    const next = f.make();
    await next.load();
    await next.sync();
    expect(f.api.mutate).toHaveBeenCalledTimes(1);
    await expect(next.command(id, old)).rejects.toBe(revoked);
    expect(next.getSnapshot().trips[id]).toBeUndefined();
    await next.command(id, replacement);
    expect(vi.mocked(f.api.mutate).mock.calls.map(([, input]) => input.command)).toEqual([old, old, replacement]);
    expect(save.mock.calls.every(([, raw]) => !raw.includes(old.token) && !raw.includes(replacement.token))).toBe(true);
    const restored = f.make();
    await restored.load();
    expect(restored.getSnapshot().trips[id]).toEqual(joined);
    expect(restored.getSnapshot().pending).toEqual([]);
    expect(tripJoinFailure(revoked).unavailable).toBe(true);
    expect(tripJoinFailure(new Error('Offline')).message).toContain('Join trip again');
    expect(tripJoinFailure(new TripApiError(409, 'trip_full', '')).message).toContain('full');
  });

  it('scrubs legacy retries and blocked joins before sync without changing notes, drafts, photos or another account', async () => {
    const f = fixture(), first = f.make();
    await first.load();
    await first.importGuestPlan('draft-id-1234567890', newTripPlan({ name: 'My draft' }));
    await first.saveLog({ sourceTripId: null, route: joined.route, date: '2026-10-10', time: '', timeZone: 'UTC', notes: 'Personal notes', paddleAgain: '', water: [] }, id);
    await first.photo(id, 'photo-data');
    const key = first.storageKey;
    const original = JSON.parse(f.values.get(key)!);
    original.pending[0].error = 'Keep this conflict';
    const stale = { id, kind: 'trip', key: 'legacy', input: { operationId: 'legacy', command: old, baseRevision: 0 } };
    const legacy = JSON.stringify({ ...original, pending: [{ ...stale, error: 'Revoked', errorStatus: 404 }, ...original.pending, { ...stale, key: 'blocked' }] });
    f.values.set(key, legacy);
    f.values.set('paddletoday:trips:v1:bob', 'other account');
    const restored = f.make();
    await restored.load();
    expect(JSON.parse(f.values.get(key)!)).toEqual(original);
    expect(restored.getSnapshot()).toEqual(original);
    expect(f.values.get('paddletoday:trips:v1:bob')).toBe('other account');
    expect([...f.values.values()]).toContain('photo-data');
    vi.mocked(f.api.mutate).mockResolvedValueOnce({ trip: joined });
    await restored.command(id, replacement);
    expect(f.api.mutate).toHaveBeenCalledTimes(1);
    expect(restored.getSnapshot().pending).toEqual(original.pending);
    expect(restored.getSnapshot().logs).toEqual(original.logs);
    expect(restored.getSnapshot().trips[id]).toEqual(joined);
  });

  it('protects same-trip local edits and rejects an unconfirmed or disposed session', async () => {
    const f = fixture(), repo = f.make();
    await repo.load();
    await repo.savePlan(newTripPlan({ name: 'Unsent edits' }), id);
    const before = repo.getSnapshot();
    await expect(repo.command(id, replacement)).rejects.toMatchObject({ code: 'pending_edits' });
    expect(f.api.mutate).not.toHaveBeenCalled();
    expect(repo.getSnapshot()).toBe(before);
    const clean = fixture(), current = clean.make();
    await current.load();
    vi.mocked(clean.api.mutate).mockResolvedValueOnce({ trip: { ...joined, members: [] } })
      .mockImplementationOnce(async () => { current.dispose(); return { trip: joined }; });
    await expect(current.command(id, replacement)).rejects.toThrow('Membership');
    await expect(current.command(id, replacement)).rejects.toThrow('session');
    expect(clean.values.size).toBe(0);
  });

  it('does not let a concurrent list refresh overwrite confirmed membership', async () => {
    const f = fixture(), repo = f.make();
    await repo.load();
    let join: Promise<void> | undefined;
    vi.mocked(f.api.mutate).mockResolvedValueOnce({ trip: joined });
    vi.mocked(f.api.list).mockImplementationOnce(async () => {
      join = repo.command(id, replacement);
      return { trips: [], logs: [], nextCursor: null };
    });
    await repo.sync();
    await join;
    expect(repo.getSnapshot().trips[id]).toEqual(joined);
  });
});

describe('trip offline persistence', () => {
  it('retains an overnight return across reload and retry when an older service drops its date', async () => {
    const f = fixture(), repo = f.make();
    await repo.load();
    const mutate = f.api.mutate;
    vi.mocked(f.api.mutate).mockImplementationOnce(async (id, input, age) => {
      const result = await mutate(id, input, age);
      delete result.trip!.expectedDate;
      return result;
    });
    const schedule = { date: '2030-06-15', launch: '15:00', expectedDate: '2030-06-17', expected: '09:00' };
    const id = await repo.savePlan({ ...newTripPlan({ name: 'River' }), ...schedule });
    await repo.sync();
    const restored = f.make();
    await restored.load();
    expect(restored.getSnapshot().trips[id]).toMatchObject(schedule);
    const pending = restored.getSnapshot().pending[0]!;
    expect(pending.error).toContain('return date did not sync');
    await restored.retry(pending.key);
    await restored.sync();
    expect(f.remote[id]).toMatchObject(schedule);
    expect(restored.getSnapshot().pending).toHaveLength(0);
  });
  it('shows and persists vehicle additions, edits, and removal while sync is unavailable', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    const id = 'trip-id-1234567890';
    await repo.savePlan(newTripPlan({ name: 'River' }), id); await repo.sync();
    const vehicle = { id: 'vehicle-id-1234567890', driverUid: 'alice', label: 'Blue car', meeting: 'Bridge', time: '', parkedAt: '', note: '', seats: 0, passengers: [] };
    vi.mocked(f.api.mutate).mockRejectedValue(new Error('Offline'));
    await repo.command(id, { type: 'vehicle', vehicle });
    await expect(repo.sync()).rejects.toThrow('Offline');
    const restored = f.make(); await restored.load();
    expect(restored.getSnapshot().trips[id]?.shuttle).toEqual([vehicle]);
    await restored.command(id, { type: 'vehicle', vehicle: { ...vehicle, meeting: 'Lower landing' } });
    expect(restored.getSnapshot().trips[id]?.shuttle).toEqual([{ ...vehicle, meeting: 'Lower landing' }]);
    await restored.command(id, { type: 'remove-vehicle', vehicleId: vehicle.id });
    expect(restored.getSnapshot().trips[id]?.shuttle).toEqual([]);
    expect(restored.getSnapshot().pending.filter(p => p.kind === 'trip').map(p => p.input.baseRevision)).toEqual([1, 2, 3]);
  });
  it('keeps group details when an older service acknowledges but drops them, then retries with a fresh baseline', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    const id = 'trip-id-1234567890', plan = newTripPlan({ name: 'River' });
    plan.preparation!.groupSize = 2; plan.preparation!.note = 'Bring water';
    const apply = f.api.mutate;
    vi.mocked(f.api.mutate).mockImplementationOnce(async (tripId, input, age) => {
      const result = await apply(tripId, input, age);
      delete result.trip!.preparation; return result;
    });
    await repo.savePlan(plan, id);
    const original = repo.getSnapshot().pending[0]!;
    await repo.sync();
    expect(repo.getSnapshot().trips[id]?.preparation).toEqual(plan.preparation);
    expect(repo.getSnapshot().pending[0]?.error).toContain('Group details did not sync');
    const restored = f.make(); await restored.load();
    const retry = restored.getSnapshot().pending[0]!;
    expect(retry.key).not.toBe(original.key);
    expect(retry.kind === 'trip' && retry.input).toMatchObject({ baseRevision: 1, command: { type: 'plan', baseline: { title: plan.title } } });
    await restored.retry(retry.key);
    expect(restored.getSnapshot().pending).toEqual([]);
    expect(restored.getSnapshot().trips[id]?.preparation).toEqual(plan.preparation);
  });
  it('does not lose a GPS track when an older service drops its metadata', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    const value = { sourceTripId: null, route: newTripPlan({ name: 'River' }).route, date: '2026-10-05', time: '', timeZone: 'UTC', notes: '', paddleAgain: '' as const, water: [],
      track: { startedAt: '2026-10-05T16:00:00Z', endedAt: '2026-10-05T16:02:00Z', elapsedSeconds: 120, distanceMeters: 20, polylines: ['_p~iF~ps|U_ulLnnqC'] } };
    const id = 'paddle-log-1234567890';
    const remote = { ...value, id, ownerUid: 'alice', revision: 1, updatedAt: '', photos: [] };
    delete (remote as Partial<typeof remote>).track;
    f.api.log = vi.fn(async () => ({ log: remote }));
    await repo.saveLog(value, id); await repo.sync();
    expect(repo.getSnapshot().logs[id]?.track).toEqual(value.track);
    expect(repo.getSnapshot().pending[0]?.error).toContain('GPS track did not sync');
    const restored = f.make(); await restored.load();
    f.api.log = vi.fn(async () => ({ log: { ...remote, track: value.track, revision: 2 } }));
    f.api.list = vi.fn(async () => ({ trips: [], logs: [{ ...remote, track: value.track, revision: 2 }], nextCursor: null }));
    await restored.retry(restored.getSnapshot().pending[0]!.key);
    expect(restored.getSnapshot().pending).toEqual([]);
    expect(restored.getSnapshot().logs[id]?.track).toEqual(value.track);
  });
  it('durably replaces a reviewed conflict using the latest baseline and a new operation ID', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    const id = 'trip-id-1234567890', plan = newTripPlan({ name: 'River' });
    await repo.savePlan(plan, id); await repo.sync();
    const latest = structuredClone(repo.getSnapshot().trips[id]!);
    await repo.savePlan({ ...plan, title: 'Local title' }, id);
    vi.mocked(f.api.mutate).mockRejectedValueOnce(new TripApiError(409, 'trip_conflict', 'Review both versions'));
    await repo.sync();
    const pending = repo.getSnapshot().pending[0]!;
    latest.revision = 10; latest.date = '2026-10-10';
    await repo.resolveReview(pending.key, latest, { ...plan, date: latest.date, title: 'Reviewed title' });
    const restored = f.make(); await restored.load();
    const replaced = restored.getSnapshot().pending[0]!;
    expect(replaced.key).not.toBe(pending.key);
    expect(replaced.error).toBeUndefined();
    expect(replaced.kind === 'trip' && replaced.input).toMatchObject({ baseRevision: 10, command: { type: 'plan', baseline: { date: latest.date }, plan: { title: 'Reviewed title', date: latest.date } } });
  });
  it('retains the original conflict when the reviewed replacement cannot be stored', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    await repo.savePlan(newTripPlan({ name: 'River' }), 'trip-id-1234567890');
    const before = structuredClone(repo.getSnapshot());
    f.storage.setItem = async () => { throw new Error('disk full'); };
    await expect(repo.resolveReview(before.pending[0]!.key, before.trips['trip-id-1234567890']!, newTripPlan({ name: 'Changed' }))).rejects.toThrow('disk full');
    expect(repo.getSnapshot()).toEqual(before);
  });
  it('rebases reviewed private notes without replacing their photo metadata', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    const id = 'paddle-log-1234567890';
    const value = { sourceTripId: null, route: newTripPlan({ name: 'River' }).route, date: '2026-10-10', time: '', timeZone: 'America/Chicago', notes: 'Local notes', paddleAgain: '' as const, water: [] };
    await repo.saveLog(value, id);
    const latest = { ...repo.getSnapshot().logs[id]!, revision: 7, notes: 'Remote notes', photos: [{ id: 'photo-id', caption: 'River', bytes: 100, width: 10, height: 10 }] };
    await repo.resolveReview(repo.getSnapshot().pending[0]!.key, latest, value);
    expect(repo.getSnapshot().logs[id]?.photos).toEqual(latest.photos);
    expect(repo.getSnapshot().pending[0]).toMatchObject({ kind: 'log', input: { baseRevision: 7, value: { notes: 'Local notes' } } });
  });
  it('does not silently replace additional queued edits for the same item', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    const id = 'trip-id-1234567890', plan = newTripPlan({ name: 'River' });
    await repo.savePlan(plan, id); await repo.savePlan({ ...plan, title: 'Later edit' }, id);
    const before = structuredClone(repo.getSnapshot());
    await expect(repo.resolveReview(before.pending[0]!.key, before.trips[id]!, plan)).rejects.toThrow('additional saved changes');
    expect(repo.getSnapshot()).toEqual(before);
  });
  it('persists the plan and outbox together and restores them after restart', async () => {
    const f = fixture(), first = f.make(); await first.load();
    await first.savePlan(newTripPlan({ name: 'River' }), 'trip-id-1234567890');
    const restored = f.make(); await restored.load();
    expect(restored.getSnapshot().trips['trip-id-1234567890']?.route.name).toBe('River');
    expect(restored.getSnapshot().pending).toHaveLength(1);
    await restored.sync(); expect(restored.getSnapshot().pending).toHaveLength(0);
  });
  it('keeps offline changes and conflict copies through failed sync', async () => {
    const f = fixture(), repo = f.make(); await repo.load(); await repo.savePlan(newTripPlan({ name: 'River' }), 'trip-id-1234567890');
    vi.mocked(f.api.mutate).mockRejectedValueOnce(new Error('offline'));
    await expect(repo.sync()).rejects.toThrow('offline'); expect(repo.getSnapshot().pending).toHaveLength(1);
    vi.mocked(f.api.mutate).mockRejectedValueOnce(new TripApiError(409, 'trip_conflict', 'Review both versions'));
    await repo.sync(); expect(repo.getSnapshot().pending[0]?.error).toBe('Review both versions');
    const restored = f.make(); await restored.load(); expect(restored.getSnapshot().pending).toHaveLength(1);
  });
  it('does not show a successful local save when storage failed', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    f.storage.setItem = async () => { throw new Error('disk full'); };
    await expect(repo.savePlan(newTripPlan({ name: 'River' }))).rejects.toThrow('disk full');
    expect(repo.getSnapshot().pending).toEqual([]); expect(repo.getSnapshot().trips).toEqual({});
  });
  it('stores photo bytes outside the state record in Android-safe chunks and retries after restart', async () => {
    const f = fixture(), repo = f.make(); await repo.load(); const data = 'a'.repeat(900000);
    await repo.photo('log-id-1234567890', data);
    expect(f.values.get(repo.storageKey)!.length).toBeLessThan(2000);
    expect([...f.values.values()].every(v => v.length <= 131072)).toBe(true);
    const restored = f.make(); await restored.load(); await restored.sync();
    expect(f.api.uploadPhoto).toHaveBeenCalledWith('log-id-1234567890', expect.any(String), data, '', expect.any(Number));
    expect([...f.values.keys()].filter(k => k.includes(':photo:'))).toEqual([]);
  });
  it('does not apply late responses after account disposal', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    await repo.savePlan(newTripPlan({ name: 'Private river' }), 'trip-id-1234567890');
    let finish!: (v: { trip: Trip | null }) => void;
    vi.mocked(f.api.mutate).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const sync = repo.sync();
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    repo.dispose(); finish({ trip: null });
    await expect(sync).rejects.toThrow('session');
    expect(repo.getSnapshot().pending).toHaveLength(1);
  });
  it('does not let a rejected photo block another photo or a text log edit', async () => {
    const f = fixture(), repo = f.make(); await repo.load();
    const id = 'log-id-1234567890';
    await repo.photo(id, 'YWJj'); await repo.photo(id, 'ZGVm');
    await repo.saveLog({ sourceTripId: null, route: newTripPlan({ name: 'River' }).route, date: '2026-10-10', time: '', timeZone: 'UTC', notes: 'Still saved', paddleAgain: '', water: [] }, id);
    vi.mocked(f.api.uploadPhoto).mockRejectedValueOnce(new TripApiError(400, 'invalid_photo', 'Invalid image'));
    f.api.log = vi.fn(async () => ({ log: null }));
    await repo.sync();
    expect(f.api.uploadPhoto).toHaveBeenCalledTimes(2);
    expect(f.api.log).toHaveBeenCalledTimes(1);
    expect(repo.getSnapshot().pending).toHaveLength(1);
    expect(repo.getSnapshot().pending[0]?.error).toBe('Invalid image');
  });
});
