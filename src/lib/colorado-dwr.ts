import { fetchJson } from './http';
import { readingSourceLabelForProvider } from './source-adapters';
import type { GaugeReading, RiverGaugeSource } from './types';

// USGS 08251500 now directs streamflow users to Colorado DWR at this same station.
// Use the station report with an explicit UTC offset and quality flags.
const stationUrl = 'https://dwr.state.co.us/Rest/GET/api/v2/telemetrystations/telemetrystation/?format=json&abbrev=RIOLOBCO';

export async function fetchLobatos(source: RiverGaugeSource): Promise<GaugeReading | null> {
  if (source.provider !== 'co_dwr' || source.id !== 'co-dwr-RIOLOBCO' || source.siteId !== 'RIOLOBCO' ||
      source.kind !== 'direct' || source.metric !== 'discharge_cfs' || source.unit !== 'cfs') return null;

  const report = await fetchJson<{ ResultCount: number; ResultList: Record<string, unknown>[] }>(
    stationUrl, { timeoutMs: 3500, retries: 2 },
  );
  if (report?.ResultCount !== 1 || !Array.isArray(report.ResultList) || report.ResultList.length !== 1) return null;
  const row = report.ResultList[0];
  // The station can publish a numeric discharge even with flagB="Ice".
  if (row?.abbrev !== source.siteId || row.usgsStationId !== '08251500' || row.dataSourceAbbrev !== 'DWR' ||
      row.stationStatus !== 'Active' || row.parameter !== 'DISCHRG' || row.units !== 'CFS' ||
      row.flagA !== 'O' || row.flagB !== null) return null;
  const { measDateTime, measValue } = row;
  if (typeof measValue !== 'number' || !Number.isFinite(measValue) || measValue < 0 ||
      typeof measDateTime !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(measDateTime)) return null;
  const time = Date.parse(measDateTime);
  if (!Number.isFinite(time) || time > Date.now()) return null;

  return {
    sourceId: source.id,
    gaugeSource: readingSourceLabelForProvider(source.provider),
    observedAt: new Date(time).toISOString(),
    current: measValue,
    dischargeNow: measValue,
    unit: source.unit,
    gaugeHeightNow: null,
    trend: 'unknown',
    delta24h: null,
    changePercent24h: null,
    recentSamples: [],
    waterTempF: null,
    waterTempObservedAt: null,
    waterTempSource: null,
  };
}
