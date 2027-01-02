import { expect, it } from 'vitest';
import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import { firstPaddleMatch, firstPaddleReview, keepsFirstPaddle, firstPaddleFilters } from './first-paddle';
import type { ExploreFilters } from '../components/explore-filter-sheet';

const candidate = {
  generatedAt: new Date().toISOString(), rating: 'Good', readiness: { status: 'ready' }, liveData: { overall: 'live' }, confidence: { label: 'High' },
  river: { difficulty: 'easy', routeType: 'recreational', estimatedPaddleTime: '2–3 hours',
    safetyProfile: { riskLevel: 'caution', reviewStatus: 'reviewed', hazards: ['wind'] },
    putIn: { name: 'Park', latitude: 44, longitude: -92 },
    takeOut: { name: 'Bridge', latitude: 44.1, longitude: -92 } },
} as unknown as RiverSummaryApiItem;

it('selects a full easy recreational route with a current call and named landings', () => {
  expect(firstPaddleMatch(candidate)).toBe(true);
  expect(keepsFirstPaddle({ ...firstPaddleFilters, distance: '50' } as ExploreFilters)).toBe(true);
  expect(keepsFirstPaddle({ ...firstPaddleFilters, status: 'any' } as ExploreFilters)).toBe(false);
});
it('keeps planning ideas separate from good calls and excludes uncertain landings', () => {
  expect(firstPaddleReview(candidate)).toBe(false);
  const skip = { ...candidate, rating: 'No-go' as const, readiness: { ...candidate.readiness, status: 'skip' as const } };
  expect(firstPaddleReview(skip)).toBe(true);
  expect(firstPaddleReview({ ...skip, river: { ...skip.river, putIn: undefined } })).toBeFalsy();
  expect(firstPaddleReview({ ...skip, readiness: { ...skip.readiness, status: 'withheld' } })).toBe(false);
});

it.each([
  { scoreEligibility: 'planning' }, { difficulty: 'moderate' }, { routeType: 'whitewater' },
  { estimatedPaddleTime: '2–4 hours' }, { estimatedPaddleTime: 'Unknown' }, { takeOut: undefined },
  { putIn: candidate.river.takeOut }, { takeOut: { ...candidate.river.takeOut, name: 'Private ramp' } },
  { putIn: { ...candidate.river.putIn, accessPointRole: 'navigation-waypoint' } },
  { safetyProfile: undefined }, { safetyProfile: { riskLevel: 'advanced', hazards: [] } },
  { safetyProfile: { reviewStatus: 'reviewed', riskLevel: 'caution', hazards: ['access_uncertain'] } },
  { safetyProfile: { reviewStatus: 'needs_review', riskLevel: 'standard', hazards: [] } },
])('rejects unsuitable or incomplete route metadata %o', patch => {
  expect(firstPaddleMatch({ ...candidate, river: { ...candidate.river, ...patch } } as RiverSummaryApiItem)).toBeFalsy();
});
it.each([{ readiness: { status: 'verify' } }, { readiness: { status: 'ready', reviewRequired: true } },
  { rating: 'No-go' }, { rating: 'Fair' }, { liveData: { overall: 'offline' } }, { winter: { code: 'past' } },
  { confidence: { label: 'Low' } }])('does not promote restricted or uncertain rows %o', patch => {
  expect(firstPaddleMatch({ ...candidate, ...patch } as RiverSummaryApiItem)).toBeFalsy();
});
