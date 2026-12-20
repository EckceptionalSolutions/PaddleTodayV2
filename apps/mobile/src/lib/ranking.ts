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
import { routeDecisionCall } from './map-decision';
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
  const call = routeDecisionCall(row);
  return !row.readiness?.reviewRequired && (call === 'paddle' || call === 'watch') && hasCurrentCall(row, now)
    && winterSuggestionAllowed(row.winter, includeColdWaterTrips);
}

export function currentWatch(row: RiverSummaryApiItem, now: number) {
  return hasCurrentCall(row, now) && routeDecisionCall(row) === 'watch';
}

// The header can report a current Watch even when winter rules exclude the trip.
export function selectWatchForConditions(routes: RiverSummaryApiItem[], now = Date.now()) {
  let best: RiverSummaryApiItem | null = null;
  for (const row of routes) {
    if (currentWatch(row, now)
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

export function compareHomeBest(left: RiverSummaryApiItem, right: RiverSummaryApiItem) {
  return compareBestNow(left, right) || compareNearbyOrder(left, right);
}

const HOME_PICK_LIMIT = 24;

// Keep only the visible candidates. Insert after equals for stable ties at the cutoff.
function insertHomePick<T>(picks: T[], item: T, compare: (left: T, right: T) => number) {
  if (picks.length === HOME_PICK_LIMIT && compare(item, picks[HOME_PICK_LIMIT - 1]) >= 0) return;
  let low = 0;
  let high = picks.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (compare(item, picks[mid]) < 0) high = mid;
    else low = mid + 1;
  }
  picks.splice(low, 0, item);
  if (picks.length > HOME_PICK_LIMIT) picks.pop();
}

type RankedPick = { row: RiverSummaryApiItem; rank: number };

function compareRanked(left: RankedPick, right: RankedPick) {
  return right.rank - left.rank || compareScoreThenConfidence(left.row, right.row) || compareNearbyOrder(left.row, right.row);
}

function bestHomePicks(eligible: RiverSummaryApiItem[]) {
  const best: RankedPick[] = [];
  for (const row of eligible) {
    const rank = bestNowRank(row);
    const last = best[HOME_PICK_LIMIT - 1];
    if (last && rank < last.rank) continue;
    insertHomePick(best, { row, rank }, compareRanked);
  }
  return best.map(entry => entry.row);
}

export type BoardMode = 'best' | 'closest' | 'score' | 'certain';

type BoardRow = RiverSummaryApiItem & { travelMinutes?: number };
function compareClosest(left: BoardRow, right: BoardRow) {
  return (left.travelMinutes ?? Infinity) - (right.travelMinutes ?? Infinity);
}

export function selectHomeRanking(eligible: RiverSummaryApiItem[], snapshot: RiverSummaryApiItem[], mode: BoardMode) {
  if (mode === 'best') {
    const picks = bestHomePicks(eligible);
    return { picks, headline: picks[0] ?? selectWatchForConditions(snapshot) };
  }

  const compareMode = mode === 'score' ? compareTodayScore : mode === 'certain' ? compareTodayCertainty : compareClosest;
  const compare = (a: RiverSummaryApiItem, b: RiverSummaryApiItem) => compareMode(a, b) || compareNearbyOrder(a, b);
  const picks: RiverSummaryApiItem[] = [];
  let headline: RiverSummaryApiItem | null = null;
  let headlineRank = -Infinity;
  for (const row of eligible) {
    // The headline always follows Best, including rows without travel context.
    const rank = bestNowRank(row);
    if (!headline || rank > headlineRank || (rank === headlineRank && (compareScoreThenConfidence(row, headline) || compareNearbyOrder(row, headline)) < 0)) {
      headline = row;
      headlineRank = rank;
    }
    if (mode === 'closest' && !('travelMinutes' in row)) continue;
    insertHomePick(picks, row, compare);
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
  return withTravelContext(rivers, location, HOME_NEARBY_DISTANCE_MILES);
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
    if (row.liveData.overall !== 'live' || routeDecisionCall(row) !== 'skip') continue;
    if (!isNearbyRow(row)) return row;
    if (!best || compareNearbyOrder(row, best) < 0) best = row;
  }
  return best;
}

function withTravelContext(rivers: RiverSummaryApiItem[], location: StoredLocation, radius?: number): NearbyRiverPick[] {
  const nearby: NearbyRiverPick[] = [];
  for (const river of rivers) {
    const miles = distanceMiles(
      location.latitude,
      location.longitude,
      river.river.latitude,
      river.river.longitude
    );
    if (radius !== undefined && (!Number.isFinite(miles) || miles > radius)) continue;
    const travelMinutes = estimateTravelMinutes(miles);
    nearby.push({
      ...river,
      distanceMiles: miles,
      travelMinutes,
      effectiveScore: river.score - distancePenalty(travelMinutes),
    });
  }
  return nearby;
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
