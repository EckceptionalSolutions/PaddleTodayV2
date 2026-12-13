import { useLayoutEffect, useMemo, useSyncExternalStore } from 'react';
import { nextSnapshotDeadline, scheduleSnapshotDeadline, type TimedSnapshot } from '../lib/snapshot-deadline';

const initialTime = Date.now();
let now = initialTime;
let interval: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();
export function refreshFreshnessClock() {
  now = Date.now();
  listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    interval = setInterval(refreshFreshnessClock, 60_000);
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('focus', refreshFreshnessClock);
    refreshFreshnessClock();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      if (interval) clearInterval(interval);
      interval = null;
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('focus', refreshFreshnessClock);
    }
  };
}
const snapshot = () => now;
const serverSnapshot = () => initialTime;

// Query staleTime schedules revalidation; it does not expire an old response
// after failed requests. Recheck displayed freshness while a screen stays open.
const skipSubscription = () => () => {};

export function useFreshnessClock(enabled = true) {
  return useSyncExternalStore(enabled ? subscribe : skipSubscription, snapshot, serverSnapshot);
}

// The shared minute tick still updates observation ages and clock changes.
// Only mounted, enabled queries can request an earlier refresh.
export function useSnapshotDeadline(data: TimedSnapshot | undefined | (TimedSnapshot | undefined)[], projectedAt: number, enabled: boolean) {
  const deadline = useMemo(() => {
    if (!enabled) return Infinity;
    if (!Array.isArray(data)) return nextSnapshotDeadline(data, projectedAt);
    return data.reduce<number>((next, part) => Math.min(next, nextSnapshotDeadline(part, projectedAt)), Infinity);
  }, [data, projectedAt, enabled]);
  useLayoutEffect(() => scheduleSnapshotDeadline(deadline, () => {
    // Multiple mounted queries can share a generation and wake together.
    if (now < deadline) refreshFreshnessClock();
  }), [deadline]);
}
