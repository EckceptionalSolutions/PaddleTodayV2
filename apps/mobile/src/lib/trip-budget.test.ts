import { describe, expect, it } from 'vitest';
import { tripBudget, validTripLimits } from './trip-budget';

describe('time away from home', () => {
  const limits = { maxDriveMinutes: 60, maxTotalMinutes: 240 };
  it('rules out Cannon Falls to Welch even with a short drive', () => {
    expect(tripBudget(limits, 20, '4–5 hours 15 minutes').matches).toBe(false);
    expect(tripBudget(limits, 20, '4 hours').matches).toBe(false);
  });
  it('checks both limits independently and keeps shuttle uncertainty visible', () => {
    expect(tripBudget(limits, 65, '1 hour').matches).toBe(false);
    expect(tripBudget({ maxTotalMinutes: 240 }, 65, '1 hour').matches).toBe(true);
    expect(tripBudget({ maxDriveMinutes: 60 }, 60, '8 hours').matches).toBe(true);
    expect(tripBudget(limits, 30, '2 hours').note).toContain('Verify shuttle');
    expect(tripBudget(limits, 30, '2–3 hours').matches).toBe(false);
  });
  it('uses the selected segment and rejects missing or unbounded durations', () => {
    expect(tripBudget(limits, 20, '8 hours', { estimatedHours: { max: 2 } }).matches).toBe(true);
    expect(tripBudget(limits, 20, '1 hour', { estimatedHours: null }).matches).toBe(false);
    expect(tripBudget(limits, 20, '2+ hours').matches).toBe(false);
    expect(tripBudget(limits, null, '1 hour').matches).toBe(false);
    expect(validTripLimits({})).toBe(true);
    expect(validTripLimits({ maxDriveMinutes: -1 })).toBe(false);
  });
});
