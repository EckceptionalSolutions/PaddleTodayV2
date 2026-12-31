import { describe, expect, it } from 'vitest';
import type { RiverOutlook } from '@paddletoday/api-contract';
import { matchingRange, weekendBrief, weekendDriveDifference, weekendPickReason } from './weekend-display';

const forecast = {
  label: 'Weekend (Jan 2–Jan 3)', score: 79, rating: 'Good' as const, confidence: 'Medium' as const,
  explanation: "Gauge is steady enough that today's within preferred range call should not shift much on its own. " +
    'Weekend (Jan 2-Jan 3): No thunderstorm signal is showing, 39% rain chance, winds up to 17 mph, gusts to 30 mph. Re-check this before you commit to the drive.',
  summary: 'Check before driving.', signalLine: '',
};
const outlook: RiverOutlook = { ...forecast, label: 'Weekend (Jan 2-Jan 3)', id: 'weekend', availability: 'available',
  direction: 'improving', scoreRange: { min: 65, max: 93 } };

describe('Weekend planning display', () => {
  it('matches a detail range across date punctuation and rejects changed or withheld forecasts', () => {
    expect(matchingRange(forecast, outlook)).toEqual(outlook.scoreRange);
    expect(matchingRange(forecast)).toBeNull();
    for (const changes of [{ label: 'Weekend (Jan 9-Jan 10)' }, { score: 77 }, { rating: null },
      { confidence: 'Low' }, { id: 'tomorrow' }, { availability: 'withheld' }, { scoreRange: { min: 80, max: 99 } }] as Partial<RiverOutlook>[]) {
      expect(matchingRange(forecast, { ...outlook, ...changes })).toBeNull();
    }
  });
  it('uses only reported weather and preserves unrecognized notices', () => {
    expect(weekendBrief(forecast)).toEqual({ weather: 'Rain 39% · Wind to 17 mph · Gusts 30 mph', caution: '', recheck: true });
    expect(weekendBrief({ ...forecast, explanation: 'Access closed. Weekend: 10% chance of ice.' }))
      .toEqual({ weather: '', caution: 'Access closed. Weekend: 10% chance of ice.', recheck: false });
  });
  it('keeps wind, storm, winter, gauge and access warnings alongside weather', () => {
    const note = 'Reported ice. Skip this window due to forecast strong wind. Landing closed. Gauge rising rapidly.';
    const brief = weekendBrief({ ...forecast, explanation: note + ' Weekend: Storm signal is present, 0% rain chance, gusts to 42 mph.' });
    expect(brief.caution).toBe(note);
    expect(brief.weather).toBe('Storm risk · Rain 0% · Gusts 42 mph');
  });
  it('explains a lower score with shorter travel without claiming equal river conditions', () => {
    const pick = { weekend: forecast, travelMinutes: 160 };
    const next = { weekend: { ...forecast, score: 80 }, travelMinutes: 225 };
    expect(weekendPickReason(pick, next)).toBe('Similar score, 1h 5m closer than the next pick.');
    expect(weekendPickReason(next, pick)).toBe('Scores 1 point above the next pick.');
    expect(weekendPickReason(pick, { ...next, travelMinutes: null,
      weekend: { ...forecast, confidence: 'Low' } })).toMatch(/Higher forecast confidence/);
  });
  it('omits misleading comparisons for ties, unmatched dates, and non-paddle routes', () => {
    const pick = { weekend: forecast, travelMinutes: null };
    expect(weekendPickReason(pick)).toBeNull();
    expect(weekendPickReason(pick, pick)).toBeNull();
    expect(weekendPickReason(pick, { weekend: { ...forecast, score: 60, label: 'Weekend (Jan 9-Jan 10)' }, travelMinutes: 160 })).toBeNull();
    expect(weekendPickReason(pick, { weekend: { ...forecast, score: 35, rating: 'No-go' }, travelMinutes: 160 })).toBeNull();
  });
  it('does not infer a shorter drive without distinct travel estimates', () => {
    expect(weekendDriveDifference(160, 225)).toBe('1h 5m');
    expect(weekendDriveDifference(60, 30)).toBe('30m');
    expect(weekendDriveDifference(null, 30)).toBeNull();
    expect(weekendDriveDifference(30, 30)).toBeNull();
  });
});
