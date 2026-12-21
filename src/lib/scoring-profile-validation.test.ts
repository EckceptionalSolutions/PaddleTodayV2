import { describe, expect, it } from 'vitest';
import type { RiverScoringProfile } from './types';
import { validateScoringProfile } from './scoring-profile-validation';

const profile: RiverScoringProfile = {
  thresholdModel: 'two-sided',
  tooLow: 200,
  idealMin: 300,
  idealMax: 700,
  tooHigh: 900,
  thresholdSource: { label: 'Test', url: 'https://example.com' },
  thresholdSourceStrength: 'official',
  rainfallSensitivity: 'medium',
  seasonMonths: [5, 6, 7, 8, 9],
  seasonNotes: 'Test season.',
  difficulty: 'easy',
  difficultyNotes: 'Test difficulty.',
  confidenceNotes: 'Test confidence.',
};

describe('validateScoringProfile', () => {
  it('requires an explicit finite threshold for flood flow on minimum-only routes', () => {
    const minimum = { ...profile, thresholdModel: 'minimum-only' as const, tooHigh: undefined };
    expect(validateScoringProfile(minimum)).toEqual([]);
    expect(validateScoringProfile({ ...minimum, floodAtHigh: true })).toEqual([
      expect.objectContaining({ code: 'missing-flood-threshold', severity: 'error' }),
    ]);
  });

  it('requires a separate upper limit to be finite, ordered and unambiguous', () => {
    const base = { ...profile, thresholdModel: 'minimum-only' as const, upperLimitSource: 'nps-unsafe' as const };
    expect(validateScoringProfile(base)).toEqual([]);
    for (const patch of [{ tooHigh: 200 }, { tooHigh: undefined }, { tooHigh: Infinity },
      { recommendedMaxExclusive: true }, { floodAtHigh: true }, { tooHighInclusive: true }]) {
      expect(validateScoringProfile({ ...base, ...patch })).toEqual([
        expect.objectContaining({ code: 'invalid-threshold-order', severity: 'error' }),
      ]);
    }
  });

  it('accepts ordered two-sided thresholds', () => {
    expect(validateScoringProfile(profile)).toEqual([]);
  });

  it('rejects reversed and non-finite thresholds', () => {
    expect(validateScoringProfile({ ...profile, idealMin: 800 })).toEqual([
      expect.objectContaining({ code: 'invalid-ideal-range', severity: 'error' }),
    ]);
    expect(validateScoringProfile({ ...profile, tooHigh: Number.NaN })).toEqual([
      expect.objectContaining({ code: 'incomplete-two-sided-thresholds', severity: 'error' }),
    ]);
  });

  it('allows collapsed shoulders but reports that continuous tapering is active', () => {
    expect(validateScoringProfile({ ...profile, tooLow: 300, tooHigh: 700 })).toEqual([
      expect.objectContaining({ code: 'collapsed-low-shoulder', severity: 'warning' }),
      expect.objectContaining({ code: 'collapsed-high-shoulder', severity: 'warning' }),
    ]);
  });

  it('marks minimum-only profiles without a floor as context-only', () => {
    expect(validateScoringProfile({
      ...profile,
      thresholdModel: 'minimum-only',
      tooLow: undefined,
      idealMin: undefined,
      idealMax: undefined,
      tooHigh: undefined,
    })).toEqual([
      expect.objectContaining({ code: 'missing-minimum', severity: 'warning' }),
    ]);
  });
});
