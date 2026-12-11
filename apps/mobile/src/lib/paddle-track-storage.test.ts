import { describe, expect, it } from 'vitest';
import type { PaddleTrackingSession } from './paddle-tracking';
import { createPaddleTrackStorage, PADDLE_TRACK_STORAGE_KEY as key } from './paddle-track-storage';

const first = { latitude: 45, longitude: -93, timestamp: 1 };
const route = { name: 'Test', slug: '', putInId: '', putInName: '', takeOutId: '', takeOutName: '' };
const session = (): PaddleTrackingSession => ({
  status: 'recording', route, ownerUid: 'owner', sourceTripId: null, logId: 'track', startedAt: 1,
  endedAt: null, pausedAt: null, pausedDurationMs: 0, distanceMeters: 0, segments: [[first]], lastPoint: first,
});
function fixture() {
  const values = new Map<string, string>(), writes: string[] = [];
  let failOn = '', sequence = 0;
  const store = { getItem: async (k: string) => values.get(k) ?? null,
    setItem: async (k: string, value: string) => {
      if (failOn === k) throw Error('interrupted');
      writes.push(k); values.set(k, value);
    }, removeItem: async (k: string) => { values.delete(k); } };
  return { values, writes, fail: (k: string) => { failOn = k; }, open: () => createPaddleTrackStorage(store, () => String(++sequence)) };
}
describe('paddle recording checkpoints', () => {
  it('recovers the last committed recording when migration or base rotation is interrupted', async () => {
    const f = fixture(), track = f.open(), legacy = session();
    f.values.set(key, JSON.stringify(legacy));
    f.fail(key);
    await expect(track.update(s => ({ ...s!, pausedAt: 10 }))).rejects.toThrow('interrupted');
    expect(await f.open().read()).toEqual(legacy);
    f.fail('');
    await track.update(s => s);
    const original = await f.open().read();
    f.fail(key);
    await expect(track.update(s => ({ ...s!, segments: [...s!.segments, [first]] }))).rejects.toThrow('interrupted');
    expect(await f.open().read()).toEqual(original);
  });

  it('appends only the tail, preserves segment boundaries on restart, and clears all private keys', async () => {
    const f = fixture(), track = f.open();
    await track.update(() => session());
    f.writes.length = 0;
    await Promise.all([2, 3].map(timestamp => track.update(s => {
      s!.segments[0].push({ ...first, timestamp }); return s;
    })));
    await track.update(s => ({ ...s!, lastRecordedAt: 44 }));
    expect(f.writes).toEqual([key, key, key]);
    expect((await f.open().read())!.segments[0].map(p => p.timestamp)).toEqual([1, 2, 3]);
    await track.update(s => ({ ...s!, segments: [...s!.segments, [{ ...first, timestamp: 5 }]] }));
    expect((await f.open().read())!.segments.map(row => row.length)).toEqual([3, 1]);
    await track.clear();
    expect(f.values.size).toBe(0);
  });

  it('preserves the committed base if the next base write fails or committed geometry is unavailable', async () => {
    const f = fixture(), track = f.open();
    await track.update(() => session());
    const head = f.values.get(key)!;
    const committed = [...f.values.keys()].find(k => k !== key)!;
    f.fail(committed.endsWith('0') ? committed.slice(0,-1)+'1' : committed.slice(0,-1)+'0');
    await expect(track.update(s => ({ ...s!, segments: [...s!.segments, [first]] }))).rejects.toThrow();
    expect(f.values.get(key)).toBe(head);
    f.values.delete(committed);
    await expect(f.open().update(() => session())).rejects.toThrow();
    expect(f.values.get(key)).toBe(head);
  });
  it('rotates after 128 appended points, restores the exact path and stores a paused track in the legacy format', async () => {
    const f = fixture(), track = f.open();
    await track.update(() => session());
    for (let i = 2; i <= 135; i++) await track.update(s => { s!.segments[0].push({ ...first, timestamp: i }); return s; });
    const restored = await f.open().read();
    expect(restored!.segments[0].map(p => p.timestamp)).toEqual(Array.from({ length: 135 }, (_, i) => i + 1));
    const paused = await track.update(s => ({ ...s!, status: 'paused' }));
    expect(JSON.parse(f.values.get(key)!)).toEqual(paused);
    expect(f.values.size).toBe(1);
  });

});
