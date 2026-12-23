import { upperStopLabel } from '@paddletoday/api-contract';
import { gaugeBandDisplayLabel } from '@paddletoday/api-contract';
import type { RiverDetailApiResult } from '@paddletoday/api-contract';

type GaugeBandInput = Pick<RiverDetailApiResult, 'gauge' | 'river' | 'gaugeBand' | 'gaugeBandLabel'>;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

// These sources describe a reference flow, not a verified paddling minimum.
// Keep the distinction on the card itself, including when rendering older snapshots.
function referenceNote(slug: string, floor: number, showScore: boolean) {
  const intro = showScore ? 'The score uses ' : 'This reference is based on ';
  if (slug?.startsWith('ichetucknee-river-') && floor === 246)
    return intro + 'a historical flow statistic. Florida lists no daily paddling minimum here. Check park alerts.';
  if (slug === 'buffalo-bayou-sabine-street-allens-landing' && floor === 150)
    return intro + 'typical base flow from a different gauge. Check releases, tides and obstructions downtown.';
  if (slug === 'big-cypress-bayou-lake-o-pines-spillway-jefferson' && floor === 40)
    return intro + 'an October fisheries flow. Check current dam releases and launch depth before paddling.';
  if (slug === 'greens-bayou-brock-adventure-thomas-bell-foster' && floor === 25)
    return intro + 'an upstream reading from one trip. Check local tide, wind and landing access.';
  return undefined;
}

/** Shared by the full route page and partner cards. Plotting edges are not paddling thresholds. */
export function gaugeBandVisualModel(result: GaugeBandInput | null | undefined, { showScore = true } = {}) {
  const gauge = result?.gauge;
  const profile = result?.river?.profile;
  const unit = gauge?.unit;
  if (!gauge || !finite(gauge.current) || !profile || !unit
    || (result?.river.gaugeSource?.unit && unit !== result.river.gaugeSource.unit)
    || ['unknown', 'unavailable'].includes(result.gaugeBand)) return null;
  const format = (value: number) => `${value.toLocaleString('en-US', { maximumFractionDigits: unit === 'ft' ? 2 : 0 })} ${unit}`;
  const createScale = (rawMin: number, rawMax: number) => {
    const span = Math.max(rawMax - rawMin, unit === 'ft' ? .5 : 25);
    const domainMin = rawMin - span * .06;
    const domainMax = rawMax + span * .06;
    return (value: number) => Math.min(100, Math.max(0, ((value - domainMin) / (domainMax - domainMin)) * 100));
  };
  const markerTone = ['too-low', 'too-high'].includes(result.gaugeBand) ? 'skip'
    : ['low-shoulder', 'high-shoulder', 'minimum-met'].includes(result.gaugeBand) ? 'watch' : 'good';
  const statusLabel = gaugeBandDisplayLabel(result.gaugeBand, result.gaugeBandLabel || 'Water-level range');

  if (profile.thresholdModel === 'two-sided' && finite(profile.idealMin) && finite(profile.idealMax) && profile.idealMax > profile.idealMin) {
    const idealSpan = Math.max(profile.idealMax - profile.idealMin, unit === 'ft' ? .5 : 25);
    const lowEdge = finite(profile.tooLow) && profile.tooLow < profile.idealMin ? profile.tooLow : profile.idealMin - idealSpan * .75;
    const highEdge = finite(profile.tooHigh) && profile.tooHigh > profile.idealMax ? profile.tooHigh : profile.idealMax + idealSpan * .75;
    const percent = createScale(Math.min(lowEdge, profile.idealMin, gauge.current), Math.max(highEdge, profile.idealMax, gauge.current));
    const start = percent(profile.idealMin);
    return {
      kind: 'two-sided', currentPercent: percent(gauge.current), usableStart: start,
      middleLabel: 'Preferred', referenceNote: undefined,
      usableWidth: percent(profile.idealMax) - start,
      currentLabel: format(gauge.current), statusLabel, markerTone,
      lowLabel: 'Below preferred', targetLabel: `${format(profile.idealMin)}–${format(profile.idealMax)}`, highLabel: 'Above preferred',
      ariaLabel: `Gauge ${format(gauge.current)}. ${statusLabel}. Preferred range ${format(profile.idealMin)} to ${format(profile.idealMax)}.`,
    };
  }
  const floor = profile.tooLow ?? profile.idealMin;
  if (profile.thresholdModel === 'minimum-only' && finite(floor) && (unit !== 'cfs' || floor > 0)) {
    const note = unit === 'cfs' ? referenceNote(result.river.slug, floor, showScore) : undefined;
    const status = note && result.gaugeBand === 'minimum-met' ? 'At or above reference'
      : note && result.gaugeBand === 'too-low' ? 'Below reference' : statusLabel;
    const referenceLabel = showScore ? 'Score reference ' : 'Reference flow ';
    const targetLabel = (note ? referenceLabel : 'Minimum ') + format(floor);
    const labels = {
      statusLabel: status, targetLabel, referenceNote: note,
      lowLabel: note ? 'Below reference' : 'Below minimum',
      middleLabel: note ? 'At or above' : 'Minimum met',
    };
    const description = `Gauge ${format(gauge.current)}. ${status}. ${targetLabel}. ${note ? note + ' ' : ''}`;
    if (profile.upperLimitSource && finite(profile.tooHigh) && profile.tooHigh > floor) {
      const high = profile.tooHigh;
      const percent = createScale(Math.min(gauge.current, floor), Math.max(gauge.current, high));
      const start = percent(floor);
      return {
        kind: 'minimum-only', currentPercent: percent(gauge.current), usableStart: start, usableWidth: percent(high) - start,
        currentLabel: format(gauge.current), ...labels, markerTone,
        highLabel: upperStopLabel(profile.upperLimitSource) + format(high),
        ariaLabel: description + upperStopLabel(profile.upperLimitSource) + format(high) + '.',
      };
    }
    const span = Math.max(Math.abs(gauge.current - floor), Math.abs(floor) * .5, unit === 'ft' ? 1 : 100);
    const percent = createScale(Math.min(gauge.current, floor - span * .55), Math.max(gauge.current, floor + span * 1.45));
    const start = percent(floor);
    return {
      kind: 'minimum-only', currentPercent: percent(gauge.current), usableStart: start, usableWidth: 100 - start,
      currentLabel: format(gauge.current), ...labels, markerTone,
      highLabel: 'Upper limit unknown',
      ariaLabel: description + 'No upper paddling limit established.',
    };
  }
  return null;
}
