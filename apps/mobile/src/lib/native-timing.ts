type Event = 'home' | 'detail' | 'access';
type Metric = Event | 'scrollFrameMean' | 'scrollFrameMax';

// No identifiers are emitted. The route key only pairs events in this process.
export function createNativeTiming(now: () => number, frame: (next: () => void) => void,
  emit: (metric: Metric, ms: number) => void) {
  const starts = new Map<Event, { key: string; at: number }>();
  let scrolling = false;
  return {
    start(event: Event, key = '') {
      starts.set(event, { key, at: now() });
    },
    finish(event: Event, key = '') {
      const pending = starts.get(event);
      if (!pending || pending.key !== key) return;
      starts.delete(event);
      const elapsed = now() - pending.at;
      if (elapsed > 0 && elapsed <= 60_000) emit(event, elapsed);
    },
    scroll() {
      if (scrolling) return;
      scrolling = true;
      const intervals: number[] = [];
      let last: number | undefined;
      function sample() {
        const current = now();
        if (last !== undefined) intervals.push(current - last);
        last = current;
        if (intervals.length < 20) return frame(sample);
        scrolling = false;
        emit('scrollFrameMean', intervals.reduce((a, b) => a + b, 0) / intervals.length);
        emit('scrollFrameMax', Math.max(...intervals));
      }
      frame(sample);
    },
  };
}

function enableTimings() {
  const { OS } = require('react-native').Platform;
  if (OS !== 'android' && OS !== 'ios') return;
  return createNativeTiming(() => performance.now(), next => requestAnimationFrame(next),
    (metric, ms) => console.info('[paddle-timing]', JSON.stringify({ platform: OS, metric, ms: Math.round(ms * 10) / 10 })));
}

export const nativeTiming = process.env.EXPO_PUBLIC_NATIVE_TIMINGS === '1' ? enableTimings() : undefined;
