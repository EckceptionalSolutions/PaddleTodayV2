import type { PaddleTrackingSession, RecordedTrackPoint } from './paddle-tracking';

export const PADDLE_TRACK_STORAGE_KEY = 'paddletoday:paddle-track:v1';
const maxTailPoints = 128;
type Segments = RecordedTrackPoint[][];
type Slot = 0 | 1;
type Checkpoint = {
  version: 2; slot: Slot; generation: string; tail: RecordedTrackPoint[];
  session: Omit<PaddleTrackingSession, 'segments'>;
};
type Base = { generation: string; segments: Segments };
type Store = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};
const baseKey = (slot: Slot) => PADDLE_TRACK_STORAGE_KEY + ':base:' + slot;

export function createPaddleTrackStorage(store: Store, newGeneration: () => string) {
  let queue: Promise<void> = Promise.resolve();
  let cached: Base | undefined;
  let checkedEmpty = false;
  function serial<T>(action: () => Promise<T>) {
    const result = queue.then(action);
    queue = result.then(() => {}, () => {});
    return result;
  }
  async function removeBases() {
    await Promise.all([store.removeItem(baseKey(0)), store.removeItem(baseKey(1))]);
    cached = undefined;
    checkedEmpty = true;
  }
  async function clear() {
    // Once the head is gone a restart can finish deleting either private base.
    await store.removeItem(PADDLE_TRACK_STORAGE_KEY);
    checkedEmpty = false;
    await removeBases();
  }
  async function load(): Promise<{ session: PaddleTrackingSession | null; head?: Checkpoint; base?: Base }> {
    const raw = await store.getItem(PADDLE_TRACK_STORAGE_KEY);
    if (raw === null) {
      if (!checkedEmpty) await removeBases();
      return { session: null };
    }
    checkedEmpty = false;
    const data = JSON.parse(raw) as Checkpoint | PaddleTrackingSession;
    if (!('version' in data)) {
      if (!Array.isArray(data.segments) || !['recording', 'paused', 'finished'].includes(data.status)) throw Error('Invalid saved recording.');
      return { session: data };
    }
    if (data.version !== 2 || (data.slot !== 0 && data.slot !== 1) || typeof data.generation !== 'string' ||
        !Array.isArray(data.tail) || !data.session || !['recording', 'paused', 'finished'].includes(data.session.status)) {
      throw Error('Invalid recording checkpoint.');
    }
    let base = cached;
    if (base?.generation !== data.generation) {
      const value = await store.getItem(baseKey(data.slot));
      base = value === null ? undefined : JSON.parse(value) as Base;
      if (!base || base.generation !== data.generation || !Array.isArray(base.segments)) throw Error('Recording geometry is unavailable.');
      cached = base;
    }
    const segments = base.segments.slice();
    const last = segments.length - 1;
    // The location task appends only to the open segment. Copy it so that a
    // rejected write cannot mutate the previous committed geometry in memory.
    if (last >= 0) segments[last] = segments[last].concat(data.tail);
    else if (data.tail.length) throw Error('Invalid recording segment.');
    return { session: { ...data.session, segments }, head: data, base };
  }
  return {
    read: () => serial(async () => (await load()).session),
    clear: () => serial(clear),
    update(change: (current: PaddleTrackingSession | null) => PaddleTrackingSession | null) {
      return serial(async () => {
        const { session, head, base } = await load();
        const previousSegments = session?.segments;
        const openSegment = previousSegments?.at(-1);
        const next = change(session);
        if (!next) { if (session) await clear(); return null; }
        if (next.status !== 'recording') {
          // Quiescent tracks can use the original self-contained representation.
          await store.setItem(PADDLE_TRACK_STORAGE_KEY, JSON.stringify(next));
          await removeBases();
          return next;
        }
        const { segments, ...metadata } = next;
        const last = segments.at(-1);
        const baseLength = base?.segments.at(-1)?.length ?? 0;
        // Resume starts a segment and compaction replaces the segment arrays.
        // Either change needs a new complete base. Most callbacks only append.
        const canAppend = head && base && segments === previousSegments && segments.length === base.segments.length &&
          last === openSegment && (last?.length ?? 0) >= baseLength && (last?.length ?? 0) - baseLength <= maxTailPoints;
        let checkpoint: Checkpoint;
        let newBase: Base | undefined;
        if (canAppend) {
          checkpoint = { ...head, session: metadata, tail: last?.slice(baseLength) ?? [] };
        } else {
          const slot = head?.slot === 0 ? 1 : 0;
          checkedEmpty = false;
          newBase = { generation: newGeneration(), segments: segments.map(segment => segment.slice()) };
          await store.setItem(baseKey(slot), JSON.stringify(newBase));
          checkpoint = { version: 2, slot, generation: newBase.generation, session: metadata, tail: [] };
        }
        // The previous head and its base stay readable until this single commit.
        await store.setItem(PADDLE_TRACK_STORAGE_KEY, JSON.stringify(checkpoint));
        if (newBase) cached = newBase;
        checkedEmpty = false;
        return next;
      });
    },
  };
}
