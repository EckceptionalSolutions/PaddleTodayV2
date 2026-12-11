import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WEEKEND_DISTANCE_LIMIT,
  isWithinWeekendDistanceLimit,
  parseWeekendDistanceLimit,
  WEEKEND_DISTANCE_OPTIONS,
} from './weekend-distance';

describe('weekend distance preference', () => {
  it('restores every displayed choice, including Any, from storage', () => {
    for (const { value } of WEEKEND_DISTANCE_OPTIONS) {
      expect(parseWeekendDistanceLimit(JSON.stringify(value))).toBe(value);
    }
    expect(parseWeekendDistanceLimit(null)).toBeUndefined();
    expect(parseWeekendDistanceLimit('"300"')).toBeUndefined();
    expect(parseWeekendDistanceLimit(JSON.stringify(DEFAULT_WEEKEND_DISTANCE_LIMIT))).toBe(300);
  });

  it('includes the range boundary and allows unknown distances only for Any', () => {
    expect(isWithinWeekendDistanceLimit(100, 100)).toBe(true);
    expect(isWithinWeekendDistanceLimit(100.01, 100)).toBe(false);
    expect(isWithinWeekendDistanceLimit(null, 100)).toBe(false);
    expect(isWithinWeekendDistanceLimit(null, null)).toBe(true);
  });
});
