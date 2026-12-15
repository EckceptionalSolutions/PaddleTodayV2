import { describe, expect, it } from 'vitest';
import { rivers } from '../../data/rivers';
import { scoringCalibrationCases } from '../../data/scoring-calibrations';
import { scoreRiverCondition } from '../scoring';
import { assessWeather } from './weather';
import { buildScoreBreakdown } from './breakdown';

const sample = scoringCalibrationCases[0];
const river = rivers.find(route => route.slug === sample.routeSlug)!;
const now = new Date(sample.now);

describe('trip score calculation', () => {
  it('records the uncapped result and only lists limits that lower the score, in order', () => {
    const weather = {
      ...sample.weather, temperatureF: 34, gustMph: 30,
      next12hPrecipStartsInHours: 3, next12hStormRisk: true,
    };
    const assessments = assessWeather(river, sample.gauge, weather, now);
    const { weatherAssessment, temperatureAssessment, comfortAssessment } = assessments;
    // Hold the uncapped total fixed to isolate the ordering of the limits.
    const riverQuality = 90 - weatherAssessment.points - temperatureAssessment.points - comfortAssessment.points;
    const result = buildScoreBreakdown({
      assessments, weather, riverQuality, riverQualityExplanation: 'test',
      additionalScoreLimits: [{ limit: 49, reason: 'stale gauge' }, { limit: 74, reason: 'less restrictive' }],
    });
    expect(result.rawTripScore).toBe(90);
    expect(result.finalScore).toBe(49);
    expect(result.capReasons).toEqual([
      expect.stringContaining('Cold air'), expect.stringContaining('Heavy rain'), 'stale gauge',
    ]);
  });

  it.each([sample.gauge, null])('keeps the weather breakdown aligned with the final score for gauge %#', gauge => {
    const weather = sample.weather;
    const assessments = assessWeather(river, gauge, weather, now);
    const result = scoreRiverCondition({ river, gauge, weather, now, winterPolicy: false });
    const { weatherAssessment, temperatureAssessment, comfortAssessment } = assessments;
    expect(result.scoreBreakdown).toMatchObject({
      rawTripScore: Math.round(result.riverQuality + weatherAssessment.points + temperatureAssessment.points + comfortAssessment.points),
      windAdjustment: weatherAssessment.windPoints, rainAdjustment: weatherAssessment.rainPoints,
      temperatureAdjustment: temperatureAssessment.points, comfortAdjustment: comfortAssessment.points,
      finalScore: result.score,
    });
    if (!gauge) expect(result.readiness.status).toBe('withheld');
  });
});
