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
      && (!best || compareHomeBest(row, best) < 0)) best = row;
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

function compareHomeBest(left: RiverSummaryApiItem, right: RiverSummaryApiItem) {
  return compareBestNow(left, right) || compareNearbyOrder(left, right);
}

function bestHomePicks(eligible: RiverSummaryApiItem[]) {
  const limit = 24;
  const best: { row: RiverSummaryApiItem; rank: number }[] = [];
  for (const row of eligible) {
    const rank = bestNowRank(row);
    const last = best[limit - 1];
    if (last && rank < last.rank) continue;
    let low = 0;
    let high = best.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      const other = best[mid];
      const order = other.rank - rank || compareScoreThenConfidence(row, other.row) || compareNearbyOrder(row, other.row);
      if (order < 0) high = mid;
      else low = mid + 1;
    }
    if (low === limit) continue;
    best.splice(low, 0, { row, rank });
    if (best.length > limit) best.pop();
  }
  return best.map(entry => entry.row);
}

export type BoardMode = 'best' | 'closest' | 'score' | 'certain';

export function selectHomeRanking(eligible: RiverSummaryApiItem[], snapshot: RiverSummaryApiItem[], mode: BoardMode) {
  let picks: RiverSummaryApiItem[];
  let headline: RiverSummaryApiItem | null = null;
  if (mode === 'best') {
    picks = bestHomePicks(eligible);
    headline = picks[0] ?? null;
  } else {
    for (const row of eligible) {
      if (!headline || compareHomeBest(row, headline) < 0) headline = row;
    }
    const compareMode = mode === 'score' ? compareTodayScore : compareTodayCertainty;
    picks = mode === 'closest'
      ? eligible.filter((row): row is NearbyRiverPick => 'travelMinutes' in row)
        .sort((left, right) => left.travelMinutes - right.travelMinutes || compareNearbyOrder(left, right)).slice(0, 24)
      : [...eligible].sort((left, right) => compareMode(left, right) || compareNearbyOrder(left, right)).slice(0, 24);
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
  return nearbyBoardRoutes(rivers, location).sort(compareNearbyOrder).slice(0, limit);
}

export function nearbyBoardRoutes(rivers: RiverSummaryApiItem[], location: StoredLocation) {
  return withTravelContext(rivers, location).filter(row => row.distanceMiles <= HOME_NEARBY_DISTANCE_MILES);
}

// The old board sorted nearby rows before applying the selected mode. Use that
// ordering only for ties and for choosing a representative Skip explanation.
function compareNearbyOrder(left: RiverSummaryApiItem, right: RiverSummaryApiItem) {
  if (!isNearbyRow(left) || !isNearbyRow(right)) return 0;
  return right.effectiveScore - left.effectiveScore || left.travelMinutes - right.travelMinutes || compareRivers(left, right);
}

function isNearbyRow(row: RiverSummaryApiItem): row is NearbyRiverPick {
  return 'effectiveScore' in row && 'travelMinutes' in row;
}

export function selectSkipExample(rows: RiverSummaryApiItem[]) {
  let best: RiverSummaryApiItem | undefined;
  for (const row of rows) {
    if (row.liveData.overall !== 'live' || routeDecisionPresentation(row).call !== 'skip') continue;
    if (!isNearbyRow(row)) return row;
    if (!best || compareNearbyOrder(row, best) < 0) best = row;
  }
  return best;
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
