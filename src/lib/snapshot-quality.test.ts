import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertSnapshotQuality } from './snapshot-quality';
import type { LiveDataState, LiveDataStatus } from './types';

const now = Date.parse('2026-12-23T14:46:06Z');

function result(weather: LiveDataState, gauge: LiveDataState = 'live', observedAt = '2026-12-23T14:00:00Z') {
  const liveData: LiveDataStatus = {
    overall: 'degraded', summary: '',
    gauge: { state: gauge, ageMinutes: null, detail: '' },
    weather: { state: weather, ageMinutes: null, detail: '' },
  };
  return { liveData, weather: weather === 'unavailable' ? null : { observedAt } };
}

describe('snapshot quality gate', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(now);
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('rejects the production incident despite nearly complete weather coverage', () => {
    const results = [
      ...Array.from({ length: 1380 }, () => result('stale')),
      ...Array.from({ length: 5 }, () => result('unavailable')),
      ...Array.from({ length: 7 }, () => result('live')),
    ];
    expect(() => assertSnapshotQuality(results)).toThrow('fresh weather 0.5%');
  });

  it('accepts 85% fresh weather and tolerates isolated missing readings', () => {
    const results = [
      ...Array.from({ length: 17 }, () => result('live')),
      result('stale'), result('unavailable'), result('stale'),
    ];
    expect(() => assertSnapshotQuality(results)).not.toThrow();
  });

  it('excludes observations that expired while other routes were being scored', () => {
    const early = result('live', 'live', '2026-12-23T11:45:00Z');
    const results = [...Array.from({ length: 16 }, () => result('live')),
      early, result('stale'), result('unavailable'), result('stale')];
    expect(() => assertSnapshotQuality(results)).toThrow('fresh weather 80%');
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('freshWeather=16/20 (80%)'));
    expect(early.liveData.weather.state).toBe('live');
  });

  it('keeps the three-hour boundary inclusive and rejects invalid timestamps', () => {
    expect(() => assertSnapshotQuality([result('live', 'live', '2026-12-23T11:46:06Z')])).not.toThrow();
    expect(() => assertSnapshotQuality([result('live', 'live', 'invalid')])).toThrow('fresh weather 0%');
  });

  it('still protects gauge coverage and rejects empty captures', () => {
    expect(() => assertSnapshotQuality([result('live', 'unavailable')])).toThrow('usable gauge 0%');
    expect(() => assertSnapshotQuality([])).toThrow('no river scores');
  });
});
