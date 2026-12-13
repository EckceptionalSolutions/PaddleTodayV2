import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHomeExpiryTimer } from './home-board-cache.js';

describe('open Today board', () => {
  const now = Date.parse('2026-12-12T18:03:00Z');
  const row = (delta: number) => ({ winterValidUntil: new Date(now + delta).toISOString() });
  afterEach(() => { vi.useRealTimers(); });

  it('uses one timer for the next in-range deadline and advances after a render', () => {
    vi.useFakeTimers({ now });
    const rows = [row(-1), row(2000), row(1000), row(1000), {}];
    const render = vi.fn((): void => { board.schedule(rows); });
    const board = createHomeExpiryTimer(render);
    board.schedule(rows);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(999);
    expect(render).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(render).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(render).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels obsolete locations and rechecks when the tab wakes', () => {
    vi.useFakeTimers({ now });
    const render = vi.fn();
    const board = createHomeExpiryTimer(render);
    board.schedule([row(100)]);
    board.schedule([row(200)]);
    vi.advanceTimersByTime(100);
    expect(render).not.toHaveBeenCalled();
    vi.setSystemTime(now + 200);
    board.recheck();
    expect(render).toHaveBeenCalledTimes(1);
    board.schedule([row(300)]);
    board.schedule([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
