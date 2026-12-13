import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDetailRenderer } from './detail-expiry.js';

describe('route conditions in a browser tab', () => {
  const now = Date.parse('2026-12-12T17:16:04.886Z');
  const route = {
    score: 88, rating: 'Good', readiness: { status: 'ready' }, liveData: { overall: 'live' },
    outlooks: [{ availability: 'available', score: 85, rating: 'Good' }],
    winterValidUntil: new Date(now + 1000).toISOString(),
  };

  afterEach(() => vi.useRealTimers());

  it('withdraws the current score and outlook on an open page without changing the cached object', () => {
    vi.useFakeTimers({ now });
    const render = vi.fn();
    createDetailRenderer(render).show(route);
    vi.advanceTimersByTime(999);
    expect(render).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenLastCalledWith(route);
    vi.advanceTimersByTime(1);
    expect(render).toHaveBeenLastCalledWith(expect.objectContaining({
      score: null, rating: null, readiness: expect.objectContaining({ status: 'withheld' }),
      liveData: expect.objectContaining({ overall: 'degraded' }),
      outlooks: [expect.objectContaining({ availability: 'withheld', score: null })],
    }));
    expect(route.score).toBe(88);
    expect(route.outlooks[0].score).toBe(85);
  });

  it('checks cache hydration immediately and rejects invalid deadlines', () => {
    vi.useFakeTimers({ now: now + 1000 });
    const render = vi.fn();
    const page = createDetailRenderer(render);
    page.show(route);
    page.show({ ...route, winterValidUntil: 'invalid' });
    expect(render.mock.calls.map(([item]) => item.readiness.status)).toEqual(['withheld', 'withheld']);
  });

  it('replaces an old timer, keeps a current Watch and catches up on resume', () => {
    vi.useFakeTimers({ now });
    const render = vi.fn();
    const page = createDetailRenderer(render);
    page.show(route);
    const watch = { ...route, readiness: { status: 'verify' }, winterValidUntil: new Date(now + 2000).toISOString() };
    page.show(watch);
    vi.advanceTimersByTime(1000);
    expect(render).toHaveBeenLastCalledWith(watch);
    vi.setSystemTime(now + 2000);
    page.recheck();
    expect(render.mock.lastCall?.[0].readiness.status).toBe('withheld');
    expect(vi.getTimerCount()).toBe(0);
    page.show({ ...route, winterValidUntil: undefined });
    expect(render.mock.lastCall?.[0].readiness.status).toBe('ready');
  });

  it('preserves a stronger skip warning on expiry', () => {
    vi.useFakeTimers({ now: now + 1000 });
    const render = vi.fn();
    const readiness = { status: 'skip', reason: 'Access closed.' };
    createDetailRenderer(render).show({ ...route, readiness });
    expect(render).toHaveBeenLastCalledWith(expect.objectContaining({ readiness, score: null }));
  });
});
