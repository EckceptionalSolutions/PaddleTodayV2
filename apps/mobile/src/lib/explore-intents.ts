import { firstPaddleFilters } from './first-paddle';
import { defaultFilters, type ExploreFilters } from '../components/explore-filter-sheet';

export const EXPLORE_PREFERENCES_STORAGE_KEY = 'paddletoday:explore-preferences:v4';

export type ExploreIntentId =
  | 'all-routes'
  | 'best-nearby'
  | 'clean-now'
  | 'watch'
  | 'no-call'
  | 'skip'
  | 'time-budget'
  | 'first-paddle'
  | 'quick-float'
  | 'full-day'
  | 'camping';

const exploreIntentIds = new Set<ExploreIntentId>([
  'all-routes',
  'best-nearby',
  'clean-now',
  'watch',
  'no-call',
  'skip',
  'time-budget',
  'first-paddle',
  'quick-float',
  'full-day',
  'camping',
]);

export function isExploreIntentId(value: unknown): value is ExploreIntentId {
  return typeof value === 'string' && exploreIntentIds.has(value as ExploreIntentId);
}

export function filtersForExploreIntent(
  intent: ExploreIntentId,
  context: { locationReady: boolean },
  base: ExploreFilters = defaultFilters
): ExploreFilters {
  if (intent === 'first-paddle') {
    return { ...base, ...firstPaddleFilters, sort: context.locationReady ? 'nearest' : 'best',
      distance: context.locationReady ? '100' : 'any' };
  }
  if (intent === 'time-budget') {
    return { ...base, status: 'any', sort: 'nearest', maxDriveMinutes: 60, maxTotalMinutes: 240 };
  }

  if (intent === 'all-routes') {
    return { ...defaultFilters, status: 'any' };
  }

  if (intent === 'best-nearby') {
    return {
      ...base,
      sort: 'nearest',
      distance: context.locationReady ? '100' : 'any',
      status: 'any',
      rating: 'any',
    };
  }

  if (intent === 'clean-now') {
    return {
      ...base,
      sort: context.locationReady ? 'nearest' : 'best',
      distance: context.locationReady ? '100' : 'any',
      status: 'clean',
      rating: 'any',
    };
  }

  if (intent === 'watch') {
    return {
      ...base,
      sort: context.locationReady ? 'nearest' : 'best',
      distance: context.locationReady ? '100' : 'any',
      status: 'watch',
      rating: 'any',
    };
  }

  if (intent === 'skip') {
    return {
      ...base,
      sort: context.locationReady ? 'nearest' : 'best',
      distance: context.locationReady ? '100' : 'any',
      status: 'skip',
      rating: 'any',
    };
  }

  if (intent === 'no-call') {
    return {
      ...base,
      sort: context.locationReady ? 'nearest' : 'best',
      distance: context.locationReady ? '100' : 'any',
      status: 'no-call',
      rating: 'any',
    };
  }

  if (intent === 'quick-float') {
    return {
      ...base,
      sort: context.locationReady ? 'nearest' : 'best',
      distance: context.locationReady ? '100' : 'any',
      difficulty: 'easy-moderate',
      routeType: 'non-whitewater',
      paddleTime: 'up-to-3',
      status: 'any',
      rating: 'any',
    };
  }

  if (intent === 'camping') {
    return {
      ...base,
      sort: context.locationReady ? 'nearest' : 'best',
      distance: context.locationReady ? '150' : 'any',
      camping: 'supported',
      status: 'any',
      rating: 'any',
    };
  }

  return {
    ...base,
    sort: 'score',
    difficulty: 'any',
    routeType: 'all',
    paddleTime: 'full-day',
    status: 'any',
    rating: 'any',
  };
}

export function labelForExploreIntent(intent: ExploreIntentId) {
  if (intent === 'first-paddle') return 'First paddle';
  if (intent === 'time-budget') return 'Time away';

  if (intent === 'all-routes') return 'All routes';
  if (intent === 'best-nearby') return 'Best nearby';
  if (intent === 'clean-now') return 'Paddle routes';
  if (intent === 'watch') return 'Watch routes';
  if (intent === 'no-call') return 'Routes without a call';
  if (intent === 'skip') return 'Skip routes';
  if (intent === 'quick-float') return 'Quick floats';
  if (intent === 'camping') return 'Camping routes';
  return 'Full-day routes';
}

export function descriptionForExploreIntent(intent: ExploreIntentId, locationReady: boolean) {
  if (intent === 'first-paddle') return 'Easy recreational routes up to three hours with a Paddle call.';
  if (intent === 'time-budget') return 'Include the drive out and back and leave time for a shuttle.';

  if (intent === 'all-routes') return 'Browse routes across all conditions.';
  const suffix = locationReady ? ' near you' : '';
  if (intent === 'best-nearby') return `Nearby routes sorted by drive time${suffix}.`;
  if (intent === 'clean-now') return `Paddle today routes${suffix}, with Strong and Good conditions ranked by score.`;
  if (intent === 'watch') return `Routes to watch${suffix}.`;
  if (intent === 'no-call') return `Routes that need current evidence before PaddleToday can make a call${suffix}.`;
  if (intent === 'skip') return `Skip routes${suffix} for a clear reason to hold off.`;
  if (intent === 'quick-float') return `Easy or moderate routes under three hours${suffix}.`;
  if (intent === 'camping') return `Routes with camping support${suffix}.`;
  return 'Full-day single-day routes sorted by score.';
}
