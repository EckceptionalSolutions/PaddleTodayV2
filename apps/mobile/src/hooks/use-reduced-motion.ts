import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Virtualized cards share one preference read and one native subscription.
const listeners = new Set<() => void>();
let reduced = true;
let stop: (() => void) | undefined;

function update(value: boolean) {
  if (value === reduced) return;
  reduced = value;
  for (const notify of listeners) notify();
}

function observeMotion() {
  if (Platform.OS === 'web') {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => update(query.matches);
    query.addEventListener('change', change);
    change();
    return () => query.removeEventListener('change', change);
  }
  let pending = true;
  const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
    pending = false;
    update(value);
  });
  void AccessibilityInfo.isReduceMotionEnabled().then(value => {
    if (pending) update(value);
  }).catch(() => { /* Keep the conservative no-motion default. */ });
  return () => { pending = false; subscription.remove(); };
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  stop ??= observeMotion();
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      stop?.();
      stop = undefined;
      reduced = true;
    }
  };
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => reduced, () => true);
}
