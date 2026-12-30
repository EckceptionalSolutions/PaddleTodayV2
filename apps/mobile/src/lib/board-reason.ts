import { buildScoreBreakdownViewModel, type RiverDetailApiResult, type RiverSummaryApiItem } from '@paddletoday/api-contract';
import { decisionCopy } from '../river-detail/decision-copy';
import { routeDecisionCall } from './map-decision';

type Route = RiverSummaryApiItem | RiverDetailApiResult;

// Winter timing can replace the original readiness text. Prefer independent
// cautions, then the actual score limit, then the strongest documented factor.
export function pastWindowDriver(route: Route, timing: string) {
  const limiting = 'checklist' in route && route.checklist?.find(item =>
    item.status !== 'go' && decisionCopy(item.detail, [timing]));
  if (limiting) return decisionCopy(limiting.detail, [timing]);

  const score = route.scoreBreakdown;
  if (score && score.finalScore === route.winter?.cap && score.rawTripScore > score.finalScore) {
    return 'The paddle window limits today’s score to ' + score.finalScore + '.';
  }
  if (score) {
    const factors = buildScoreBreakdownViewModel(score, { includeLimit: false }).rows;
    const largest = factors.filter(row => row.value < 0 && row.explanation?.trim())
      .sort((a, b) => a.value - b.value)[0];
    const explanation = largest?.explanation || score.riverQualityExplanation;
    if (explanation) return decisionCopy(explanation, [timing]);
  }
  // Compact summaries do not include checklist or score explanations.
  // Report the supplied gauge context without inferring a cause or a trend.
  return route.gaugeBandLabel?.trim() ? 'Gauge · ' + route.gaugeBandLabel.trim() : '';
}

export function boardReason(route: Route, fallback: string) {
  if (route.winter?.code !== 'past') return fallback;
  const timing = decisionCopy(route.winter.reason);
  const warning = decisionCopy(route.readiness?.reason || '', [timing]);
  const other = decisionCopy(fallback, [timing, warning]);
  const driver = warning || other || (route.liveData?.overall === 'live' && routeDecisionCall(route) !== 'unavailable'
    ? pastWindowDriver(route, timing) : '');
  return [driver, warning && other, timing].filter(Boolean).join('\n');
}
