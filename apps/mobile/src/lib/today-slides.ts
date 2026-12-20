import { boundedPaddleTimeHours, hasCampingSupport, type RiverSummaryApiItem } from '@paddletoday/api-contract';
import { routeDecisionCall } from './map-decision';
import { compareHomeBest, currentWatch, eligibleTodayPick, type NearbyRiverPick } from './ranking';

export type TodaySlide = {
  route: NearbyRiverPick;
  label: 'Recommended' | 'Closest' | 'Next closest' | 'Highest rated' | 'Quick float' | 'Camping' | 'Watch report' | 'Conditions only';
};

export function watchExplanation(slides: TodaySlide[]) {
  const codes = slides.map(({ route }) => route.winter?.code);
  const ice = slides.map(({ route }) => route.winter).filter(w => w?.code === 'possible-ice');
  if (ice.some(w => w?.iceContext === 'reported')) return 'Ice reported at a nearby gauge. Check the channel and both access points.';
  if (ice.some(w => w?.iceContext !== 'recent-freeze')) return 'Possible ice on nearby rivers. Check the channel and both access points.';
  if (ice.length) return 'Recent freeze. Water temperature unknown. Check the launch, channel and landing for ice.';
  if (codes.includes('water') || codes.includes('cold-water')) return 'Cold water is a concern on nearby rivers.';
  return 'Conditions need a closer look before you plan a trip.';
}

function quickFloat({ river }: RiverSummaryApiItem) {
  return river.routeType === 'recreational' && (river.difficulty === 'easy' || river.difficulty === 'moderate')
    && (boundedPaddleTimeHours(river.estimatedPaddleTime)?.max ?? Infinity) <= 3;
}

function sameRiver(a: NearbyRiverPick, b: NearbyRiverPick) {
  return a.river.slug === b.river.slug || (a.river.riverId && a.river.riverId === b.river.riverId)
    || a.river.name.trim().toLowerCase() === b.river.name.trim().toLowerCase();
}

// Use the whole nearby board. A camping route can fall outside the top score shortlist.
export function todaySlides(nearby: NearbyRiverPick[], includeColdWater: boolean, now = Date.now()) {
  const eligible = nearby.filter(row => eligibleTodayPick(row, includeColdWater, now));
  const paddles = eligible.filter(row => routeDecisionCall(row) === 'paddle');
  const slides: TodaySlide[] = [];

  function add(label: TodaySlide['label'], rows: NearbyRiverPick[], matches: (row: NearbyRiverPick) => boolean) {
    let best: NearbyRiverPick | undefined;
    for (const row of rows) {
      if (!matches(row) || slides.some(slide => sameRiver(slide.route, row))) continue;
      if (!best || compareHomeBest(row, best) < 0) best = row;
    }
    if (best) slides.push({ label, route: best });
    return best;
  }

  if (!paddles.length) {
    // A winter-excluded Watch may still explain conditions, never a trip suggestion.
    const reports = eligible.length ? eligible : nearby.filter(row => currentWatch(row, now));
    const label = eligible.length ? 'Watch report' : 'Conditions only';
    for (let i = 0; i < 5; i++) {
      if (!add(label, reports, () => true)) break;
    }
    return { slides, recommendedCount: paddles.length };
  }

  const first = add('Recommended', paddles, () => true)!;
  let closest = Infinity;
  let highest = first.score;
  for (const row of paddles) {
    if (!sameRiver(first, row)) closest = Math.min(closest, row.distanceMiles);
    highest = Math.max(highest, row.score);
  }
  add(closest > first.distanceMiles ? 'Next closest' : 'Closest', paddles, row => row.distanceMiles === closest);
  add('Highest rated', paddles, row => row.score === highest);
  add('Quick float', paddles, quickFloat);
  add('Camping', paddles, row => hasCampingSupport(row.river.logistics?.campingClassification));
  return { slides, recommendedCount: paddles.length };
}
