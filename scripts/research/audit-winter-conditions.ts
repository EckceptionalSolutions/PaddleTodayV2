/** Usage: npx tsx scripts/research/audit-winter-conditions.ts BOARD.json DETAIL_DIRECTORY REPORT.json [PRIOR_CHECKOUT] */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { eligibleTodayPick } from '../../apps/mobile/src/lib/ranking';
import { isViableRecommendationItem } from '../../src/scripts/board-domain.js';
import { serializeSummaryResult } from '../../src/lib/api-contract';
import { winterDayWindow, winterAirCoverage, winterWaterStatus } from '@paddletoday/api-contract';
import type { RiverDetailResponse, RiverSummaryResponse } from '@paddletoday/api-contract';
import { getRiverBySlug, listScoredRivers } from '../../src/lib/rivers';
import { forecastDateKey } from '../../src/lib/forecast-time';
import { assessWinterDay, isReviewedWaterStation, ratingForScore } from '../../src/lib/winter-rating';
import { scoreRiverCondition } from '../../src/lib/scoring';
import { WEATHER_STALE_MINUTES } from '../../src/lib/weather-freshness';

const [boardPath, directory, output, priorCheckout] = process.argv.slice(2);
if (!output) throw new Error('Pass the saved summary, route detail directory, and output JSON path.');
const board: RiverSummaryResponse = JSON.parse(readFileSync(boardPath, 'utf8'));
const priorScorer: typeof scoreRiverCondition | undefined = priorCheckout
  ? (await import(pathToFileURL(resolve(priorCheckout, 'src/lib/scoring.ts')).href)).scoreRiverCondition : undefined;

function suggestions(result: ReturnType<typeof scoreRiverCondition>, includeColdWaterTrips: boolean, now: number) {
  const row = serializeSummaryResult(result);
  return {
    web: isViableRecommendationItem({ cardRoute: row }, includeColdWaterTrips, now),
    mobile: eligibleTodayPick(row, includeColdWaterTrips, now),
  };
}
const counts: Record<string, Record<string, number>> = {};
function count(group: string, key: string) {
  const bucket = counts[group] ??= {};
  bucket[key] = (bucket[key] ?? 0) + 1;
}
const rows = [];
const seen = new Set<string>();
for (const item of board.rivers) {
  const slug = item.river.slug;
  if (seen.has(slug)) throw new Error('Duplicate summary route ' + slug);
  seen.add(slug);
  count('published', item.rating);
  const file = join(directory, slug + '.json');
  if (!existsSync(file)) { count('excluded', 'detail missing'); continue; }
  const { generatedAt, result }: RiverDetailResponse = JSON.parse(readFileSync(file, 'utf8'));
  const river = getRiverBySlug(slug);
  if (!river || result.river.slug !== slug || generatedAt !== board.generatedAt || result.score !== item.score) {
    count('excluded', 'catalog or snapshot mismatch'); continue;
  }
  const { weather, gauge } = result;
  const now = Date.parse(generatedAt);
  const args = { river, gauge, weather, now };
  const station = [river.gaugeSource, ...(river.fallbackGaugeSources ?? [])].find(s => s.id === gauge?.sourceId);
  const reviewed = !!gauge && isReviewedWaterStation(river, gauge.sourceId);
  const zone = weather?.timeZone;
  const window = zone ? winterDayWindow(forecastDateKey(generatedAt, zone)!, zone) : { start: now, end: now + 1 };
  window.start = Math.max(window.start, now);
  const rawWater = winterWaterStatus(gauge, true, now, window.end);
  const water = winterWaterStatus(gauge, reviewed, now, window.end);
  const age = now - Date.parse(weather?.observedAt ?? '');
  const air = zone && age >= -300000 && age <= WEATHER_STALE_MINUTES * 60000
    ? winterAirCoverage(weather, window) : null;
  count('provider', station?.provider ?? river.gaugeSource.provider);
  count('providerWater', (station?.provider ?? river.gaugeSource.provider) + '/' + rawWater);
  count('configuredStation', station?.kind ?? 'no matched reading');
  count('waterReadingBeforeStationReview', rawWater);
  count('waterAfterStationReview', water);
  // An unreviewed series may be stale. Preserve both dimensions for coverage.
  count('waterByFreshnessAndReview', rawWater + '/' + water);
  count('hourlyAir', air?.complete ? 'complete' : Number.isFinite(air?.minimum) ? 'partial' : 'unavailable');
  count('iceFlag', gauge?.iceObservedAt ? 'flag present' : 'not recorded');
  const current = scoreRiverCondition({ river, gauge, weather, now: new Date(now), winterPolicy: false });
  const candidate = scoreRiverCondition({ river, gauge, weather, now: new Date(now), winterPolicy: true });
  const prior = priorScorer?.({ river, gauge, weather, now: new Date(now), winterPolicy: true });
  const priorPicks = prior && suggestions(prior, false, now);
  const casual = suggestions(candidate, false, now);
  const optedIn = suggestions(candidate, true, now);
  for (const platform of ['web', 'mobile'] as const) {
    for (const [label, picks] of [['prior', priorPicks], ['casual', casual], ['optedIn', optedIn]] as const) {
      if (picks) count('suggestions-' + platform + '-' + label, picks[platform] ? 'eligible' : 'excluded');
    }
  }
  if (prior) {
    count('priorToRevised', prior.rating + ' -> ' + candidate.rating);
    count('scoreVsPrior', prior.score === candidate.score ? 'same' : candidate.score > prior.score ? 'higher' : 'lower');
    count('reviewedFreshVsPrior', String(rawWater === 'fresh' && !!prior.winterTrip?.representative)
      + ' -> ' + String(water === 'fresh'));
    count('winterVsPrior', (prior.winter?.code ?? 'none') + ' -> ' + (candidate.winter?.code ?? 'none'));
    const priorOptedIn = suggestions(prior, true, now);
    for (const platform of ['web', 'mobile'] as const) {
      count('optInVsPrior-' + platform, String(priorOptedIn[platform]) + ' -> ' + String(optedIn[platform]));
      count('defaultVsPrior-' + platform, String(priorPicks![platform]) + ' -> ' + String(casual[platform]));
    }
  }
  const reason = candidate.winter?.code ?? 'none';
  count('replayBaselineAgreement', current.rating === item.rating ? 'matches published rating' : 'differs from published rating');
  count('replayTransitions', current.rating + ' -> ' + candidate.rating);
  count('winterReason', reason);
  count('candidate', candidate.rating);
  // An explicitly hypothetical extension. Holding published scores fixed isolates just the new ceiling.
  const direct = assessWinterDay({ ...args, representative: station?.kind === 'direct' });
  const directRating = ratingForScore(Math.min(item.score, direct?.cap ?? 100));
  count('directStationScenario', item.rating + ' -> ' + directRating);
  rows.push({ slug, state: river.state, provider: station?.provider ?? river.gaugeSource.provider,
    station: gauge?.sourceId ?? null, rawWater, water, waterF: gauge?.waterTempF ?? null, waterTime: gauge?.waterTempObservedAt ?? null,
    air: air?.complete ? 'complete' : 'incomplete', minimumAirF: Number.isFinite(air?.minimum) ? air?.minimum : null,
    priorScore: prior?.score, priorRating: prior?.rating, priorReason: prior?.winter?.code, priorPicks, casual, optedIn, warning: candidate.winter?.reason,
    oldScore: current.score, newScore: candidate.score, oldRating: current.rating, newRating: candidate.rating, reason, directRating });
}
const report = { generatedAt: board.generatedAt, catalogScored: listScoredRivers().length, boardCount: board.rivers.length, matched: rows.length, counts, rows };
// Keep each reach on one line so changes are reviewable across full-catalog reruns.
const summary = JSON.stringify({ ...report, rows: undefined }, null, 2);
const rowLines = rows.map(row => '    ' + JSON.stringify(row));
writeFileSync(output, summary.slice(0, -2) + ',\n  "rows": [\n' + rowLines.join(',\n') + '\n  ]\n}\n');
console.log(JSON.stringify({ ...report, rows: undefined }, null, 2));
