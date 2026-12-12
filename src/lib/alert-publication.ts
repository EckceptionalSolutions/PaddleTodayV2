import { createHash } from 'node:crypto';
import type { JsonStorage } from './blob-storage';
import { assertScoredCatalogCoverage } from './catalog-coverage';
import { DETAIL_BATCH_COUNT, DETAIL_BATCH_FORMAT, isRiverDetailBatch } from './snapshot-detail-batches';
import type { RiverDetailSnapshot, RiverSummarySnapshot } from './river-snapshots';

export type LocalReader = Pick<JsonStorage, 'kind' | 'readJson'>;
export type Catalog = { revision: string; slugs: string[] };
type Score = RiverSummarySnapshot['rivers'][number] | RiverDetailSnapshot['result'];

// Compare the fields used by currentCallBlocker. Other detail fields are also
// bound to the digest, but the summary and detail serializers differ there.
function callFields(row: Score) {
  return JSON.stringify([row.generatedAt, row.river.slug, row.river.scoreEligibility,
    row.score, row.rating, row.readiness?.status, row.confidence?.label,
    row.liveData?.overall, !!row.gaugeContext, row.winter?.exclude, row.winterValidUntil]);
}

// Pin the worker to the producer's last summary commit, not the latest detail
// being written. Read the summary once per run, then check its version again
// immediately before a handoff. No local fixture fallbacks are authoritative.
export async function readAlertCommit(
  storage: Pick<JsonStorage, 'readJsonWithEtag' | 'readEtag'>,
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
  const rows = new Map(summary.rivers.map(row => [row.river.slug, callFields(row)]));
  if (summary.detailLayout !== undefined && summary.detailLayout !== DETAIL_BATCH_FORMAT) throw new Error('Unknown snapshot layout');
  return {
    publication: { generatedAt: summary.generatedAt, detailLayout: summary.detailLayout },
    matches(slug: string, snapshot: RiverDetailSnapshot) {
      return snapshot.result.river.slug === slug && snapshot.generatedAt === summary.generatedAt &&
        snapshot.result.generatedAt === summary.generatedAt && rows.get(slug) === callFields(snapshot.result);
    },
    async current() {
      const latest = storage.readEtag ? await storage.readEtag(name) : (await storage.readJsonWithEtag(name)).etag;
      return latest === etag;
    },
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
  function add(snapshot: RiverDetailSnapshot) {
    const result = snapshot.result;
    const slug = result?.river?.slug;
    const row = rows.get(slug);
    if (!row || snapshots.has(slug) || snapshot.generatedAt !== stamp || result.generatedAt !== stamp ||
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
  return { snapshots, manifest: digest.digest('hex') };
}
