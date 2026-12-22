import { stagePolicy } from '@paddletoday/api-contract';
import { getRoutePreviewPhoto } from '../data/route-gallery';
import { riverOutfitterReviews } from '../data/river-outfitters';
import { isScoreEligible } from '../data/route-publication';
import { fullRouteDistanceMiles } from './route-segments';
import type { River } from './types';

// Project only the public catalog fields used by the dashboard. Planning routes can
// have a gauge and a profile, but their bounds are not used for public scoring.
export function routeCoverageRow(route: River) {
  const { slug, name, reach, state, profile, gaugeSource } = route;
  const review = route.riverId ? riverOutfitterReviews[route.riverId] : undefined;
  const matched = review && 'outfitters' in review && review.outfitters.some(op => op.routes.includes(slug));
  const bound = (value?: number) => value != null && Number.isFinite(value) ? value : null;
  return {
    slug, name, reach, state,
    scoring: isScoreEligible(route) ? {
      lower: bound(profile.tooLow),
      upper: bound(profile.tooHigh),
      stageCheck: Boolean(stagePolicy(slug)),
      unit: gaugeSource.unit,
      source: profile.thresholdSourceStrength,
    } : null,
    photo: getRoutePreviewPhoto(route).sourceKind,
    outfitter: matched ? 'Matched' : review ? 'No match' : 'Unreviewed',
    miles: fullRouteDistanceMiles(route),
  };
}

export type CoverageRow = ReturnType<typeof routeCoverageRow>;
