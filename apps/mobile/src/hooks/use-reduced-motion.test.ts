import { expect, it, vi } from 'vitest';

it('shares a single motion query across mounted cards and ignores stale reads', async () => {
  const remove = vi.fn();
  let resolve!: (value: boolean) => void;
  const read = vi.fn(() => new Promise<boolean>(done => { resolve = done; }));
  const listen = vi.fn((_event: string, _callback: (value: boolean) => void) => ({ remove }));
  vi.doMock('react-native', () => ({
    Platform: { OS: 'android' },
    AccessibilityInfo: { addEventListener: listen, isReduceMotionEnabled: read },
  }));
  const notify = vi.fn();
  const subscriptions: (() => void)[] = [];
  vi.doMock('react', () => ({
    useSyncExternalStore(subscribe: (listener: () => void) => () => void, snapshot: () => boolean) {
      subscriptions.push(subscribe(() => notify(snapshot())));
      return snapshot();
    },
  }));
  const { useReducedMotion } = await import('./use-reduced-motion');
  expect(useReducedMotion()).toBe(true);
  expect(useReducedMotion()).toBe(true);
  expect(read).toHaveBeenCalledTimes(1);
  expect(listen).toHaveBeenCalledTimes(1);
  listen.mock.calls[0][1](false);
  resolve(true);
  await Promise.resolve();
  expect(notify.mock.calls).toEqual([[false], [false]]);
  subscriptions[0]();
  expect(remove).not.toHaveBeenCalled();
  subscriptions[1]();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(useReducedMotion()).toBe(true);
  expect(read).toHaveBeenCalledTimes(2);
  subscriptions[2]();
  resolve(false);
  await Promise.resolve();
  expect(useReducedMotion()).toBe(true);
  subscriptions[3]();
});
