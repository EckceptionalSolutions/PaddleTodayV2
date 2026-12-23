import { describe, expect, it } from 'vitest';
import { gaugeBandVisualModel } from './gauge-band-visual';
import type { RiverDetailApiResult } from '@paddletoday/api-contract';

function input() {
  return { river: { gaugeSource: { unit: 'ft' }, profile: { thresholdModel: 'two-sided', idealMin: 2, idealMax: 4, tooLow: 1, tooHigh: 6 } },
    gauge: { current: 3, unit: 'ft' }, gaugeBand: 'ideal', gaugeBandLabel: 'Within preferred range' } as RiverDetailApiResult;
}

describe('shared water-range graphic', () => {
  it.each([
    ['ichetucknee-river-north-launch-south-takeout', 246, 'historical flow'],
    ['big-cypress-bayou-lake-o-pines-spillway-jefferson', 40, 'fisheries'],
    ['greens-bayou-brock-adventure-thomas-bell-foster', 25, 'one trip'],
    ['buffalo-bayou-sabine-street-allens-landing', 150, 'different gauge'],
  ] as const)('explains the scoring reference without promising navigability for %s', (slug, floor, source) => {
    const value = input();
    value.river.slug = slug;
    value.river.profile.thresholdModel = 'minimum-only';
    value.river.profile.tooLow = floor;
    value.river.gaugeSource.unit = value.gauge!.unit = 'cfs';
    value.gauge!.current = floor;
    value.gaugeBand = 'minimum-met';
    const reference = gaugeBandVisualModel(value)!;
    expect(reference.statusLabel).toBe('At or above reference');
    expect(reference.targetLabel).toBe('Score reference ' + floor + ' cfs');
    expect(reference.ariaLabel).toContain(source);
    expect(reference.markerTone).toBe('watch');
    expect(reference.referenceNote).toMatch(/^The score uses /);
    const plain = gaugeBandVisualModel(value, { showScore: false })!;
    expect(plain.targetLabel).toBe('Reference flow ' + floor + ' cfs');
    expect(plain.referenceNote).toBe(reference.referenceNote!.replace('The score uses ', 'This reference is based on '));
    expect(plain.ariaLabel).toContain(plain.referenceNote);
    expect(plain.ariaLabel).toContain(plain.targetLabel);
    expect(plain.ariaLabel).not.toMatch(/score|scoring/i);
    expect(plain.currentPercent).toBe(reference.currentPercent);
    value.gauge!.current = floor - 1;
    value.gaugeBand = 'too-low';
    expect(gaugeBandVisualModel(value)).toMatchObject({ markerTone: 'skip', statusLabel: 'Below reference' });
    if (floor === 40) {
      value.river.profile.upperLimitSource = 'guide-at';
      value.river.profile.tooHigh = 3000;
      value.gauge!.current = 3100;
      value.gaugeBand = 'too-high';
      const high = gaugeBandVisualModel(value)!;
      expect(high.markerTone).toBe('skip');
      expect(high.highLabel).toContain('3,000 cfs');
      expect(high.statusLabel).toBe('Too high');
      const plainHigh = gaugeBandVisualModel(value, { showScore: false })!;
      expect(plainHigh.ariaLabel).toContain(high.highLabel);
      expect(plainHigh.ariaLabel).not.toMatch(/score|scoring/i);
    }
  });
  it('places a preferred reading inside the preferred interval', () => {
    const model = gaugeBandVisualModel(input())!;
    expect(model.currentPercent).toBeGreaterThan(model.usableStart);
    expect(model.currentPercent).toBeLessThan(model.usableStart + model.usableWidth);
  });
  it('places low and high observations on the corresponding side', () => {
    const value = input(); value.gauge!.current = 0; value.gaugeBand = 'too-low';
    const low = gaugeBandVisualModel(value)!;
    expect(low.currentPercent).toBeLessThan(low.usableStart);
    expect(low.markerTone).toBe('skip');
    value.gauge!.current = 10; value.gaugeBand = 'too-high';
    const high = gaugeBandVisualModel(value)!;
    expect(high.currentPercent).toBeGreaterThan(high.usableStart + high.usableWidth);
    expect(high.currentPercent).toBeLessThanOrEqual(100);
  });
  it('keeps a zero-foot minimum and discloses the unknown upper limit', () => {
    const value = input(); value.river.profile.thresholdModel = 'minimum-only'; value.river.profile.tooLow = 0; value.gaugeBand = 'minimum-met';
    expect(gaugeBandVisualModel(value)).toMatchObject({ kind: 'minimum-only', highLabel: 'Upper limit unknown', targetLabel: 'Minimum 0 ft' });
  });
  it('does not interpret missing, unknown or mismatched-unit readings', () => {
    const value = input(); value.gaugeBand = 'unknown';
    expect(gaugeBandVisualModel(value)).toBeNull();
    value.gaugeBand = 'ideal'; value.gauge!.current = NaN;
    expect(gaugeBandVisualModel(value)).toBeNull();
    value.gauge!.current = 3; value.gauge!.unit = 'cfs';
    expect(gaugeBandVisualModel(value)).toBeNull();
  });
});
