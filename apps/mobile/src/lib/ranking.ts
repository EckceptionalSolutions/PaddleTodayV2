import {
  buildTodayBoardSnapshot,
  compareTodayBoardQuality,
  compareTodayCertainty,
  compareTodayScore,
  compareTodayScoreThenConfidence,
  todayBoardRank,
  winterSuggestionAllowed,
  type RiverSummaryApiItem,
} from '@paddletoday/api-contract';
import { routeDecisionPresentation } from './map-decision';
import {
  distanceMiles,
  distancePenalty,
  estimateTravelMinutes,
  type StoredLocation,
} from './location';

export interface NearbyRiverPick extends RiverSummaryApiItem {
  distanceMiles: number;
  travelMinutes: number;
  effectiveScore: number;
}

export const HOME_NEARBY_DISTANCE_MILES = 100;

function hasCurrentCall(row: RiverSummaryApiItem, now: number) {
  return row.liveData.overall === 'live'
    && (!row.winterValidUntil || Date.parse(row.winterValidUntil) > now);
}

export function eligibleTodayPick(row: RiverSummaryApiItem, includeColdWaterTrips = false, now = Date.now()) {
  const call = routeDecisionPresentation(row).call;
  return (call === 'paddle' || call === 'watch') && hasCurrentCall(row, now)
    && winterSuggestionAllowed(row.winter, includeColdWaterTrips);
}

// The header can report a current Watch even when winter rules exclude the trip.
export function selectWatchForConditions(routes: RiverSummaryApiItem[], now = Date.now()) {
  let best: RiverSummaryApiItem | null = null;
  for (const row of routes) {
    if (hasCurrentCall(row, now) && routeDecisionPresentation(row).call === 'watch'
      && (!best || compareBestNow(row, best) < 0)) best = row;
  }
  return best;
}

export function selectBestNowPicks(
  rivers: RiverSummaryApiItem[],
  location: StoredLocation | null | undefined,
  limit = 5
) {
  const scored = location
    ? withTravelContext(rivers, location)
    : rivers;

  return [...scored].sort(compareBestNow).slice(0, limit);
}

function compareBestNow(left: RiverSummaryApiItem, right: RiverSummaryApiItem) {
  return bestNowRank(right) - bestNowRank(left) || compareScoreThenConfidence(left, right);
}

export type BoardMode = 'best' | 'closest' | 'score' | 'certain';

export function selectHomeRanking(eligible: RiverSummaryApiItem[], snapshot: RiverSummaryApiItem[], mode: BoardMode) {
  let picks: RiverSummaryApiItem[];
  let headline: RiverSummaryApiItem | null = null;
  if (mode === 'best') {
    picks = selectBestNowPicks(eligible, undefined, 24);
    headline = picks[0] ?? null;
  } else {
    for (const row of eligible) {
      if (!headline || compareBestNow(row, headline) < 0) headline = row;
    }
    picks = mode === 'closest'
      ? eligible.filter((row): row is NearbyRiverPick => 'travelMinutes' in row)
        .sort((left, right) => left.travelMinutes - right.travelMinutes).slice(0, 24)
      : [...eligible].sort(mode === 'score' ? compareTodayScore : compareTodayCertainty).slice(0, 24);
  }
  return { picks, headline: headline ?? selectWatchForConditions(snapshot) };
}

export function selectTopPicks(rivers: RiverSummaryApiItem[], limit = 5) {
  return [...rivers].sort(compareRivers).slice(0, limit);
}

export function selectNearbyPicks(
  rivers: RiverSummaryApiItem[],
  location: StoredLocation,
  limit = 5
): NearbyRiverPick[] {
  return withTravelContext(rivers, location)
    .filter((river) => river.distanceMiles <= HOME_NEARBY_DISTANCE_MILES)
    .sort((left, right) => {
      if (left.effectiveScore !== right.effectiveScore) {
        return right.effectiveScore - left.effectiveScore;
      }

      if (left.travelMinutes !== right.travelMinutes) {
        return left.travelMinutes - right.travelMinutes;
      }

      return compareRivers(left, right);
    })
    .slice(0, limit);
}

function withTravelContext(rivers: RiverSummaryApiItem[], location: StoredLocation): NearbyRiverPick[] {
  return rivers.map((river) => {
    const miles = distanceMiles(
      location.latitude,
      location.longitude,
      river.river.latitude,
      river.river.longitude
    );
    const travelMinutes = estimateTravelMinutes(miles);
    return {
      ...river,
      distanceMiles: miles,
      travelMinutes,
      effectiveScore: river.score - distancePenalty(travelMinutes),
    };
  });
}

export function buildBoardSnapshot(rivers: RiverSummaryApiItem[]) {
  return buildTodayBoardSnapshot(rivers);
}

function compareRivers(left: RiverSummaryApiItem, right: RiverSummaryApiItem) {
  return compareTodayBoardQuality(left, right);
}

function bestNowRank(river: RiverSummaryApiItem | NearbyRiverPick) {
  const travelPenalty = 'travelMinutes' in river ? distancePenalty(river.travelMinutes) : 0;
  return todayBoardRank(river, travelPenalty);
}

function compareScoreThenConfidence(left: RiverSummaryApiItem, right: RiverSummaryApiItem) {
  return compareTodayScoreThenConfidence(left, right);
}
