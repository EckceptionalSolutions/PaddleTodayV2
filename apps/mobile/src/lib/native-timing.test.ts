import { it, expect, vi } from 'vitest';
import { createNativeTiming } from './native-timing';

it('pairs only the matching route once and never emits identifiers', () => {
  const emit = vi.fn();
  let t = 10;
  const timer = createNativeTiming(() => t, vi.fn(), emit);
  timer.start('detail', 'private');
  timer.finish('detail', 'other');
  t = 99;
  timer.finish('detail', 'private');
  timer.finish('detail', 'private');
  timer.start('access', 'private');
  t += 61_000;
  timer.finish('access', 'private');
  expect(emit.mock.calls).toEqual([['detail', 89]]);
});

it('samples twenty complete frame intervals without overlapping drags', () => {
  const queue: (() => void)[] = [];
  const emit = vi.fn();
  let t = 0;
  const timer = createNativeTiming(() => t, cb => queue.push(cb), emit);
  timer.scroll();
  timer.scroll();
  while (queue.length) {
    t += t === 16 ? 36 : 16;
    queue.shift()!();
  }
  expect(emit.mock.calls).toEqual([['scrollFrameMean', 17], ['scrollFrameMax', 36]]);
});
