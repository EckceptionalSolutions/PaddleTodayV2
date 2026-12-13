import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SNAPSHOT_MAX_AGE_MS, type RiverSummaryResponse } from '@paddletoday/api-contract';
import { nextSnapshotDeadline, scheduleSnapshotDeadline } from './snapshot-deadline';

const start = Date.parse('2026-12-12T17:00:00Z');
const stamp = (offset: number) => new Date(start + offset).toISOString();

describe('open snapshot deadlines', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(start);
  });
  afterEach(() => { vi.useRealTimers(); });

  it('refreshes at the next deadline, including adjacent deadlines within the minute', () => {
    const data = { generatedAt: stamp(0), rivers: [40000, 5000, 5000, 5001].map(ms => ({
      generatedAt: stamp(0), winterValidUntil: stamp(ms),
    })) } as RiverSummaryResponse;
    const ticks: number[] = [];
    function project() {
      ticks.push(Date.now() - start);
      scheduleSnapshotDeadline(nextSnapshotDeadline(data, Date.now()), project);
    }
    project();
    vi.advanceTimersByTime(4999);
    expect(ticks).toEqual([0]);
    vi.advanceTimersByTime(1);
    expect(ticks).toEqual([0, 5000]);
    vi.advanceTimersByTime(55000);
    expect(ticks).toEqual([0, 5000, 5001, 40000]);
  });

  it('honors the inclusive board age and an older row independently', () => {
    const data = { generatedAt: stamp(0), rivers: [{ generatedAt: stamp(-5000) }] } as RiverSummaryResponse;
    expect(nextSnapshotDeadline(data, start)).toBe(start + SNAPSHOT_MAX_AGE_MS - 4999);
    expect(nextSnapshotDeadline(data, start + SNAPSHOT_MAX_AGE_MS)).toBe(start + SNAPSHOT_MAX_AGE_MS + 1);
    expect(nextSnapshotDeadline(data, start + SNAPSHOT_MAX_AGE_MS + 1)).toBe(Infinity);
  });

  it('cancels replaced timers and catches a deadline passed between projection and subscription', () => {
    const refresh = vi.fn();
    const cancel = scheduleSnapshotDeadline(start + 1000, refresh);
    cancel?.();
    scheduleSnapshotDeadline(nextSnapshotDeadline(undefined, start), refresh);
    vi.advanceTimersByTime(2000);
    expect(refresh).not.toHaveBeenCalled();
    scheduleSnapshotDeadline(start + 1000, refresh);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reschedules when the device clock moves back', () => {
    const refresh = vi.fn();
    scheduleSnapshotDeadline(start + 2000, refresh);
    vi.setSystemTime(start - 1000);
    vi.advanceTimersByTime(2999);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
