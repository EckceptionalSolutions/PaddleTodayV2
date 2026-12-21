import { createHash } from 'node:crypto';
import type { JsonStorage } from './blob-storage';
import { assertScoredCatalogCoverage, catalogRevision } from './catalog-coverage';
import { isScoreEligible } from '../data/route-publication';
import { conditionZoneIdForRiver } from './condition-zones';
import { sharesThresholdSeries } from './gauge-compatibility';
import type { River } from './types';
import { DETAIL_BATCH_COUNT, DETAIL_BATCH_FORMAT, isRiverDetailBatch } from './snapshot-detail-batches';
import type { RiverDetailSnapshot, RiverSummarySnapshot, WeekendSummarySnapshot } from './river-snapshots';

export type LocalReader = Pick<JsonStorage, 'kind' | 'readJson'>;
type Model = { zone: string; series: ReadonlyMap<string, string> };
export type Catalog = { revision: string; slugs: string[]; knownUnscored?: ReadonlySet<string>; models?: ReadonlyMap<string, Model> };

// The public catalog revision only covers membership. Pin scoring identities
// separately from the writer's evidence without importing the route database.
export function alertCatalog(routes: River[], inventory: readonly Pick<River, 'slug'>[] = routes): Catalog {
  const models = new Map<string, Model>();
  for (const route of routes.filter(isScoreEligible)) {
    const primary = route.gaugeSource;
    const sources = [primary, ...(route.fallbackGaugeSources ?? [])];
    const series = new Map(sources.filter(candidate => sharesThresholdSeries(primary, candidate))
      .map(source => [source.id, source.unit]));
    models.set(route.slug, { zone: conditionZoneIdForRiver(route), series });
  }
  // Only explicit inventory members can be held. Unknown slugs and missing
  // details for scored routes remain failures, even with a valid summary.
  const knownUnscored = new Set(inventory.map(route => route.slug).filter(slug => !models.has(slug)));
  return { revision: catalogRevision(routes), slugs: [...models.keys()], models, knownUnscored };
}

function currentZone(catalog: Catalog, river: { slug: string; conditionZoneId?: string }) {
  // Minimal synthetic fixtures have neither model data nor a serialized zone.
  if (!catalog.models) return river.conditionZoneId === undefined;
  const expected = catalog.models.get(river.slug);
  return !!expected && river.conditionZoneId === expected.zone;
}

function currentDetail(catalog: Catalog, result: RiverDetailSnapshot['result']) {
  if (!currentZone(catalog, result.river)) return false;
  if (!catalog.models) return true;
  // A missing observation is valid for an unavailable score, never a live one.
  const gauge = result.gauge;
  if (!gauge) return result.liveData?.overall !== 'live';
  const unit = catalog.models.get(result.river.slug)?.series.get(gauge.sourceId);
  return unit !== undefined && unit === gauge.unit;
}

type Score = RiverSummarySnapshot['rivers'][number] | RiverDetailSnapshot['result'];

// Compare the fields used by currentCallBlocker. Other detail fields are also
// bound to the digest, but the summary and detail serializers differ there.
function callFields(row: Score) {
  return JSON.stringify([row.generatedAt, row.river.slug, row.river.conditionZoneId, row.river.scoreEligibility,
    row.score, row.rating, row.readiness?.status, row.confidence?.label,
    row.liveData?.overall, !!row.gaugeContext, row.winter?.exclude, row.winterValidUntil, ...(row.flowGuard ? [row.flowGuard] : [])]);
}

// Pin the worker to the producer's last summary commit, not the latest detail
// being written. Read the summary once per run, then check its version again
// immediately before a handoff. No local fixture fallbacks are authoritative.
type VersionedStorage = Pick<JsonStorage, 'readJsonWithEtag' | 'readEtag'>;

async function unchanged(storage: VersionedStorage, name: string, version: string) {
  const latest = storage.readEtag ? await storage.readEtag(name) : (await storage.readJsonWithEtag(name)).etag;
  return latest === version;
}

async function readSummaryCommit(
  storage: VersionedStorage,
  name: string,
  catalog: Catalog,
) {
  const { value: summary, etag } = await storage.readJsonWithEtag<RiverSummarySnapshot>(name);
  if (!summary || !etag || !catalog.revision || summary.catalog?.revision !== catalog.revision ||
      !catalog.slugs.length || summary.catalog.scoredRoutes !== catalog.slugs.length ||
      summary.riverCount !== catalog.slugs.length || !Number.isFinite(Date.parse(summary.generatedAt))) {
    throw new Error('Invalid alert commit');
  }
  assertScoredCatalogCoverage(catalog.slugs, summary.rivers.map(row => row.river.slug));
  if (summary.detailLayout !== undefined && summary.detailLayout !== DETAIL_BATCH_FORMAT) throw new Error('Unknown snapshot layout');
  return { summary, current: () => unchanged(storage, name, etag) };
}

// The public display can fall back to today's scores when the outlook is absent.
// Only an actual weekend export from the committed generation may trigger a push.
export async function readAreaAlertBoards(
  storage: VersionedStorage, name: string, weekendName: string, catalog: Catalog, includeWeekend: boolean,
) {
  const { summary, current } = await readSummaryCommit(storage, name, catalog);
  const { generatedAt, rivers: today } = summary;
  if (today.some(row => row.generatedAt !== generatedAt)) throw new Error('Mixed area alert generation');
  const eligibleToday = today.filter(row => currentZone(catalog, row.river));
  const todayOnly = { generatedAt, today: eligibleToday, weekend: null, current: (weekend: boolean) => weekend ? Promise.resolve(false) : current() };
  if (!includeWeekend) return todayOnly;
  try {
    const { value, etag } = await storage.readJsonWithEtag<WeekendSummarySnapshot>(weekendName);
    const routes = new Map(today.map(row => [row.river.slug, row]));
    if (!value || !etag || value.generatedAt !== generatedAt || value.rivers.length !== value.riverCount ||
        value.riverCount + value.withheldCount !== today.length) return todayOnly;
    for (const row of value.rivers) {
      const source = routes.get(row.river.slug);
      if (!source || row.river.conditionZoneId !== source.river.conditionZoneId ||
          row.generatedAt !== generatedAt || row.current.score !== source.score ||
          row.current.rating !== source.rating || row.liveData.overall !== source.liveData.overall ||
          row.river.latitude !== source.river.latitude || row.river.longitude !== source.river.longitude ||
          row.flowGuard?.validUntil !== source.flowGuard?.validUntil || row.winterValidUntil !== source.winterValidUntil) return todayOnly;
      routes.delete(row.river.slug);
    }
    return {
      generatedAt, today: eligibleToday, weekend: value.rivers.filter(row => currentZone(catalog, row.river)),
      current: async (weekend: boolean) => (!weekend || await unchanged(storage, weekendName, etag)) && await current(),
    };
  } catch {
    // Surface the missing board to the worker without dropping valid Today calls.
    return todayOnly;
  }
}

export async function readAlertCommit(storage: VersionedStorage, name: string, catalog: Catalog) {
  const { summary, current } = await readSummaryCommit(storage, name, catalog);
  const rows = new Map(summary.rivers.filter(row => currentZone(catalog, row.river))
    .map(row => [row.river.slug, callFields(row)]));
  return {
    publication: { generatedAt: summary.generatedAt, detailLayout: summary.detailLayout },
    ...(catalog.knownUnscored ? { knownUnscored: catalog.knownUnscored } : {}),
    matches(slug: string, snapshot: RiverDetailSnapshot) {
      return snapshot.result.river.slug === slug && currentDetail(catalog, snapshot.result) &&
        snapshot.generatedAt === summary.generatedAt &&
        snapshot.result.generatedAt === summary.generatedAt && rows.get(slug) === callFields(snapshot.result);
    },
    current,
  };
}

// The reader is rooted at one immutable export of the raw snapshot namespace.
// Do not use the latest-detail API: it can normalize, cache or synthesize a result.
export async function readAlertPublication(source: LocalReader, catalog: Catalog, generated: number) {
  if (source.kind !== 'local') throw new Error('Local snapshots only');
  const stamp = new Date(generated).toISOString();
  const summary = await source.readJson<RiverSummarySnapshot>('summary.json');
  const slugs = new Set(catalog.slugs);
  if (!slugs.size || slugs.size !== catalog.slugs.length || !catalog.revision ||
    !summary || summary.generatedAt !== stamp || summary.catalog?.revision !== catalog.revision ||
    summary.catalog.scoredRoutes !== slugs.size || summary.riverCount !== slugs.size || !Array.isArray(summary.rivers)) {
    throw new Error('Invalid alert summary');
  }
  assertScoredCatalogCoverage(catalog.slugs, summary.rivers.map(row => row.river.slug));
  const snapshots = new Map<string, RiverDetailSnapshot>();
  const rows = new Map(summary.rivers.map(row => [row.river.slug, row]));
  const digest = createHash('sha256').update(JSON.stringify(summary));
  const summaryHash = digest.copy().digest('hex');
  function add(snapshot: RiverDetailSnapshot) {
    const result = snapshot.result;
    const slug = result?.river?.slug;
    const row = rows.get(slug);
    if (!row || snapshots.has(slug) || !currentDetail(catalog, result) ||
      snapshot.generatedAt !== stamp || result.generatedAt !== stamp ||
      !Number.isFinite(result.score) || !result.rating || !result.readiness?.status ||
      !result.liveData?.overall || !result.confidence?.label || callFields(result) !== callFields(row)) {
      throw new Error('Invalid alert detail');
    }
    snapshots.set(slug, snapshot);
  }
  if (summary.detailLayout === DETAIL_BATCH_FORMAT) {
    for (let bucket = 0; bucket < DETAIL_BATCH_COUNT; bucket++) {
      const batch = await source.readJson<unknown>(DETAIL_BATCH_FORMAT + '/' + String(bucket).padStart(2, '0') + '.json');
      if (!isRiverDetailBatch(batch) || batch.bucket !== bucket || batch.generatedAt !== stamp) {
        throw new Error('Invalid alert detail bucket');
      }
      for (const result of batch.results) add({ generatedAt: stamp, result });
    }
  } else if (summary.detailLayout === undefined) {
    for (const slug of slugs) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Invalid route key');
      const detail = await source.readJson<RiverDetailSnapshot>('details/' + slug + '.json');
      if (!detail || detail.result?.river?.slug !== slug) throw new Error('Missing alert detail');
      add(detail);
    }
  } else throw new Error('Unsupported detail layout');
  if (snapshots.size !== slugs.size) throw new Error('Incomplete alert publication');
  for (const slug of [...slugs].sort()) digest.update('\n').update(JSON.stringify(snapshots.get(slug)));
  // Refuse a publication that changed while reading the route files.
  if (JSON.stringify(await source.readJson('summary.json')) !== JSON.stringify(summary)) throw new Error('Summary changed');
  return { snapshots, manifest: digest.digest('hex'), summaryHash };
}
