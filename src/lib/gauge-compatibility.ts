import { staleMinutesForGaugeProvider } from './source-adapters';
import type { GaugeReading, River, RiverGaugeSource } from './types';

// A route profile authorizes its primary series. Cross-provider or cross-site
// equivalence needs a separate reviewed profile, even when both report flow.
export function sharesThresholdSeries(primary: RiverGaugeSource, candidate: RiverGaugeSource) {
  return candidate.provider === primary.provider && candidate.siteId === primary.siteId
    && candidate.metric === primary.metric && candidate.unit === primary.unit
    && primary.unit === (primary.metric === 'discharge_cfs' ? 'cfs' : 'ft')
    && (candidate === primary || (
      candidate.sameSeriesAs === primary.id && candidate.kind === 'direct'
      && (primary.unit !== 'ft' || (!!primary.datum && primary.datum === candidate.datum))
    ));
}

export function gaugeAuthority(river: River, reading: GaugeReading, now: number) {
  const matches = [river.gaugeSource, ...(river.fallbackGaugeSources ?? [])]
    .filter(source => source.id === reading.sourceId && source.unit === reading.unit);
  const source = matches.length === 1 ? matches[0] : undefined;
  const age = now - Date.parse(reading.observedAt);
  if (!source || !Number.isFinite(reading.current) || !(age >= -300000)) return { state: 'invalid' as const };
  if (!sharesThresholdSeries(river.gaugeSource, source)) return { state: 'incompatible' as const, source };
  if (age > staleMinutesForGaugeProvider(source.provider) * 60000) return { state: 'stale' as const, source };
  return { state: 'comparable' as const, source };
}

export function gaugeCacheKey(river: River) {
  return 'series-v2:' + JSON.stringify([river.gaugeSource, ...(river.fallbackGaugeSources ?? [])].map(s =>
    [s.id, s.provider, s.siteId, s.metric, s.unit, s.kind, s.datum, s.sameSeriesAs]));
}
