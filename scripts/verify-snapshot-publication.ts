// Exercise the actual publisher and a no-send consumer without reading live
// subscriptions or upstream data. All files are new, disposable fixtures.
import { strict as assert } from 'node:assert';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createJsonStorage } from '../src/lib/blob-storage';
import { captureRiverSnapshots } from '../src/lib/river-snapshots';
import { listRivers, listScoredRivers } from '../src/lib/rivers';
import { catalogRevision } from '../src/lib/catalog-coverage';
import { scoreRiverCondition } from '../src/lib/scoring';
import { observeAlertCommit } from '../src/lib/alert-generation-owner';
import { collectAlertCoverage } from '../src/lib/alert-coverage';
import { sealPublicationSlot } from '../src/lib/snapshot-publication';
import { DETAIL_BATCH_FORMAT } from '../src/lib/snapshot-detail-batches';

function exampleScores(rivers: ReturnType<typeof listScoredRivers>, now: Date) {
  const observedAt = now.toISOString();
  return rivers.map(river => {
    // Exactly one eligible crossing. Repeating the publication must not repeat it.
    if (river.slug !== 'rice-creek-peltier-to-long-lake') {
      return scoreRiverCondition({ river, now, gauge: null, weather: null });
    }
    const { id: sourceId, unit, provider: gaugeSource } = river.gaugeSource;
    return scoreRiverCondition({
      river, now,
      gauge: {
        sourceId, unit, gaugeSource, current: 7.1, observedAt, trend: 'steady',
        delta24h: 0, changePercent24h: 0, recentSamples: [], gaugeHeightNow: 7.1,
        dischargeNow: null, waterTempF: 72, waterTempObservedAt: observedAt, waterTempSource: null,
      },
      weather: {
        observedAt, timeZone: 'America/Chicago', temperatureF: 76, windMph: 3, gustMph: 5,
        currentPrecipitationIn: 0, next12hPrecipProbabilityMax: 0, next12hPrecipitationIn: 0,
        next12hPrecipStartsInHours: null, next12hWindMphMax: 6, next12hStormRisk: false,
        weatherCode: 0, conditionLabel: 'Clear', todayHourly: [], tomorrow: null, weekend: null,
        recentRain24hIn: 0, recentRain72hIn: 0, precipitationProbabilityNow: 0,
        rainTimingLabel: 'None', weatherSource: 'fixture', rainfallSource: 'fixture', waterTempSource: null,
      },
    });
  });
}

async function main() {
  const dir = await mkdtemp(join(tmpdir(), 'pt-publication-'));
  try {
    process.env.RIVER_SNAPSHOT_CONTAINER_SAS_URL = '';
    process.env.RIVER_SNAPSHOT_DIR = join(dir, 'snapshots');
    process.env.RIVER_SNAPSHOT_BLOB_PREFIX = 'isolated/publisher';
    const storage = createJsonStorage({
      localDirectory: join(dir, 'private'), label: 'evidence', validate: () => true, space: 0,
    });
    const rivers = listScoredRivers();
    const catalog = { revision: catalogRevision(listRivers()), slugs: rivers.map(row => row.slug) };
    const subscribers = rivers.map((river, index) => ({
      id: index.toString(16).padStart(32, '0'), riverSlug: river.slug, isActive: true,
      lastState: 'below_threshold' as const, threshold: 'good' as const, lastTriggeredAt: null,
    }));
    const start = Date.parse('2026-07-12T15:00:00Z');
    // One hour of synthetic slot time with actual elapsed I/O and processing.
    let offset = 0;
    const clock = () => Date.now() + offset;
    for (const [index, detailLayout] of (['legacy', DETAIL_BATCH_FORMAT] as const).entries()) {
      const slot = start + (7 + index * 30) * 60_000;
      offset = slot - Date.now();
      const generated = clock();
      const receipt = await captureRiverSnapshots({
        results: exampleScores(rivers, new Date(generated)), detailLayout, generatedAt: new Date(generated).toISOString(),
        publication: {
          slot, storage, clock, activeRecipients: rivers.length,
          observe: async ({ source, latest, commit }) => {
            const checkpoint = await observeAlertCommit({
              storage, source, latest, catalog, slot, commit, subscribers, clock, stillActive: async () => true,
            });
            assert.equal(checkpoint.state, 'checked');
            assert.equal(checkpoint.evaluated, subscribers.length);
            assert.equal(checkpoint.accepted, 0);
            assert.ok(checkpoint.manifest);
          },
        },
      });
      assert.equal(receipt.storage, 'local');
      await sealPublicationSlot(storage, slot, [generated], clock());
    }
    const report = await collectAlertCoverage(storage, catalog, start, 1, clock());
    console.log(JSON.stringify({ mode: 'synthetic', routes: rivers.length, ...report }, null, 2));
    assert.equal(report.published, 2);
    assert.equal(report.checked, 2);
    assert.equal(report.timely, 2);
    assert.equal(report.totals?.evaluated, 2 * rivers.length);
    assert.equal(report.totals?.accepted, 0);
    assert.equal(report.wouldSend, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error('Offline publication verification failed', error); process.exitCode = 1; });
