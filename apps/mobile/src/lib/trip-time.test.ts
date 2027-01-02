import { describe, expect, it } from 'vitest';
import { changeLaunchDate, offlineSchedule, tripTimingError, localTripTime, mergeTripTime, parseTripTime } from './trip-time';

describe('local trip timing', () => {
  it('round trips local dates without interpreting them as UTC', () => {
    const input = '2030-06-15 09:30';
    const date = parseTripTime(input)!;
    expect(date.getHours()).toBe(9);
    expect(localTripTime(date)).toBe(input);
    expect(parseTripTime('2030-06-15T09:30')).toEqual(date);
  });
  it('rejects impossible dates and partial manual input', () => {
    for (const value of ['2030-02-29 10:00', '2030-04-31 10:00', '2030-06-15 24:00', '2030-06-15 10:60', '2030-06', '']) {
      expect(parseTripTime(value)).toBeNull();
    }
    expect(parseTripTime('2032-02-29 10:00')).not.toBeNull();
  });
  it('preserves the selected time when changing a month-end date', () => {
    const base = new Date(2030, 0, 31, 23, 45);
    expect(mergeTripTime(base, new Date(2030, 1, 2), 'date')).toBe('2030-02-02 23:45');
    expect(base.getMonth()).toBe(0);
  });
  it('preserves the chosen overnight landing date when changing the time', () => {
    const base = new Date(2030, 5, 16, 0, 30);
    expect(mergeTripTime(base, new Date(2026, 0, 1, 2, 15), 'time')).toBe('2030-06-16 02:15');
  });
});

describe('trip export chronology', () => {
  const trip = { launch: '2027-01-01 17:00', expected: '2027-01-01 23:15', checkIn: '2027-01-01 23:45' };
  it('keeps the suggested duration when moving a late launch to the morning', () => {
    expect(changeLaunchDate({ launch: '2027-01-02 21:00', expected: '2027-01-03 03:15', checkIn: '2027-01-03 03:45' },
      '2027-01-02 09:00')).toEqual({ launch: '2027-01-02 09:00', expected: '2027-01-02 15:15', checkIn: '2027-01-02 15:45' });
  });
  it('moves suggested dates together, including overnight and month boundaries', () => {
    const next = changeLaunchDate(trip, '2027-01-02 17:00');
    expect(next).toEqual({ launch: '2027-01-02 17:00', expected: '2027-01-02 23:15', checkIn: '2027-01-02 23:45' });
    const overnight = changeLaunchDate({ ...trip, expected: '2027-01-02 01:15', checkIn: '' }, '2027-01-31 17:00');
    expect(overnight.expected).toBe('2027-02-01 01:15');
    expect(tripTimingError({ ...trip, ...overnight }, true)).toBeNull();
  });
  it('checks local chronology across daylight saving changes', () => {
    const shifted = changeLaunchDate(trip, '2027-03-14 17:00');
    expect(shifted.expected).toBe('2027-03-14 23:15');
    const gap = new Date(2027, 2, 14, 2, 15);
    if (gap.getHours() !== 2) expect(parseTripTime('2027-03-14 02:15')).toBeNull();
    expect(tripTimingError({ ...trip, launch: '2027-11-07 01:30', expected: '2027-11-07 01:15', checkIn: '' })?.field).toBe('expected');
  });
  it('permits reference-only copies while requiring complete schedules for float plans', () => {
    const partial = { ...trip, expected: '', checkIn: '' };
    expect(tripTimingError(partial)).toBeNull();
    expect(tripTimingError(partial, true)?.field).toBe('expected');
    expect(tripTimingError({ ...partial, launch: '' })).toBeNull();
    expect(tripTimingError({ ...trip, checkIn: '' }, true)).toBeNull();
    expect(tripTimingError({ ...trip, expected: '' })?.field).toBe('expected');
    expect(tripTimingError({ ...trip, checkIn: 'bad' })?.field).toBe('checkIn');
  });
  it('hides impossible legacy times without changing the draft or hiding its notes', () => {
    const bad = { ...trip, launch: '2027-01-02 17:00', note: 'By the ramp' };
    const { fields, problem } = offlineSchedule(bad);
    expect(problem?.field).toBe('expected');
    expect(fields).toEqual({ launch: '', expected: '', checkIn: '', note: bad.note });
    expect(bad.launch).toBe('2027-01-02 17:00');
  });
});
