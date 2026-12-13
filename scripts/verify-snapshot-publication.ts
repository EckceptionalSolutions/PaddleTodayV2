// Exercise the actual publisher and a no-send consumer without reading live
// subscriptions or upstream data. All files are new, disposable fixtures.
import { randomBytes } from 'node:crypto';
import { audiencePath, audienceProof } from '../src/lib/alert-audience';
import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { checkpointKey, type ShadowCheckpoint } from '../src/lib/alert-shadow';
import { mkdir, mkdtemp, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createJsonStorage } from '../src/lib/blob-storage';
import { captureRiverSnapshots } from '../src/lib/river-snapshots';
import { listRivers, listScoredRivers } from '../src/lib/rivers';
import { alertCatalog } from '../src/lib/alert-publication';
import { scoreRiverCondition } from '../src/lib/scoring';
import { observeOpenPublication, recordPublicationHour } from '../src/lib/alert-generation-owner';
import { collectAlertCoverage } from '../src/lib/alert-coverage';
import { rawPublicationKey } from '../src/lib/frozen-publication';
import { closeProducerSlot, producerKey } from '../src/lib/alert-producer-inventory';
import { reconcilePublicationSlot } from '../src/lib/snapshot-publication';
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
    const producer = createJsonStorage({
      localDirectory: join(dir, 'writer'), label: 'private journal', validate: () => true, space: 0,
    });
    const latest = createJsonStorage({
      localDirectory: join(dir, 'snapshots', 'isolated', 'publisher'), label: 'published', validate: () => true,
    });
    const audienceKey = randomBytes(32);
    const rivers = listScoredRivers();
    const catalog = alertCatalog(listRivers());
    const subscribers = rivers.map((river, index) => ({
      id: index.toString(16).padStart(32, '0'), riverSlug: river.slug, isActive: true,
      attempt: null, decisionGeneration: null, generationSentAt: null, deliveryMethod: 'push' as const,
      updatedAt: new Date(0).toISOString(), lastEvaluatedAt: null,
      lastState: 'below_threshold' as const, threshold: 'good' as const, lastTriggeredAt: null,
    }));
    const start = Date.parse('2026-07-12T15:00:00Z');
    // One hour of synthetic slot time with actual elapsed I/O and processing.
    const generations: { slot: number; generated: number; archiveBytes: number }[] = [];
    let offset = 0;
    const clock = () => Date.now() + offset;
    for (const [index, detailLayout] of (['legacy', DETAIL_BATCH_FORMAT, DETAIL_BATCH_FORMAT] as const).entries()) {
      const slot = start + (index === 2 ? 37 : 7) * 60_000;
      const started = slot + (index === 1 ? 5 * 60_000 : 0);
      offset = started - Date.now();
      const generated = clock();
      await storage.writeJson(audiencePath(generated), audienceProof(generated, subscribers, audienceKey));
      const receipt = await captureRiverSnapshots({
        results: exampleScores(rivers, new Date(generated)), detailLayout, generatedAt: new Date(generated).toISOString(),
        publication: {
          slot, storage: producer, clock, activeRecipients: null, archive: true,
          ...(index === 1 ? { manualStartedAt: started } : {}),
        },
      });
      assert.equal(receipt.storage, 'local');
      const checkpoint = await observeOpenPublication({
        storage, producer, latest, catalog, slot, generated, subscribers, clock, audienceKey, stillActive: async () => true,
      });
      assert.equal(checkpoint.state, 'checked');
      assert.equal(checkpoint.evaluated, subscribers.length);
      assert.equal(checkpoint.accepted, 0);
      assert.ok(checkpoint.manifest);
      const ledger = await producer.readJson<Parameters<typeof reconcilePublicationSlot>[0]>(producerKey(slot));
      assert.ok(ledger);
      const archiveBytes = (await stat(join(dir, 'writer', rawPublicationKey(generated)))).size;
      generations.push({ slot, generated, archiveBytes });
      assert.deepEqual(ledger.commits.map(row => row.activeRecipients), index === 1 ? [null, null] : [null]);
      assert.equal(await storage.readJson(producerKey(slot)), null);
      if (index === 0) continue; // A manual generation will share this slot.
      // Model the separate end-of-slot export. Only the synthetic controller
      // supplies the count. Never patch the writer or backdate an evaluation.
      offset = slot + 1_800_000 - Date.now();
      const closed = reconcilePublicationSlot(ledger, {
        slot, closedAt: clock(), attempts: ledger.commits.map(row => ({ ...row, activeRecipients: subscribers.length })),
      }, clock());
      await closeProducerSlot(storage, closed);
      assert.match(closed.commits[0].detailManifest ?? '', /^[a-f0-9]{64}$/);
      if (index === 1) await recordPublicationHour(storage, catalog, start / 3_600_000, clock);
    }
    const report = await collectAlertCoverage(storage, catalog, start, 1, clock(), audienceKey);
    // Verify the operator command against the actual local export, including
    // both detail layouts and a manual publication with a deferred tally.
    const keyFile = join(dir, 'fixture.key');
    await writeFile(keyFile, audienceKey, { mode: 0o600 });
    const audit = (...options: string[]) => {
      const run = spawnSync(process.execPath, [...process.execArgv, 'scripts/audit-alert-publications.ts',
        join(dir, 'private'), new Date(start).toISOString(), '1', new Date(clock()).toISOString(), ...options],
      { encoding: 'utf8', windowsHide: true });
      assert.ok(run.stdout.length > 0 && !run.stderr.includes(keyFile));
      assert.ok(!run.stdout.includes('audienceMac') && !run.stdout.includes('summaryHash') &&
        !run.stdout.includes(audienceKey.toString('hex')));
      return { status: run.status, result: JSON.parse(run.stdout) };
    };
    const signed = audit('--threshold-only', keyFile);
    assert.equal(signed.status, 0);
    assert.deepEqual(signed.result, report);
    const unsigned = audit();
    assert.equal(unsigned.status, 1);
    assert.equal(unsigned.result.thresholdIntegrity, 'unchecked');
    const missingArea = audit('--include-area', keyFile);
    assert.equal(missingArea.status, 1);
    assert.equal(missingArea.result.unknown, 3);
    assert.equal(missingArea.result.combined.timelyPercent, null);
    const path = checkpointKey(generations[0].generated);
    const checkpoint = await storage.readJson<ShadowCheckpoint>(path);
    assert.ok(checkpoint?.checked);
    await storage.writeJson(path, { ...checkpoint, checked: checkpoint.checked + 1 });
    const altered = audit('--threshold-only', keyFile);
    assert.equal(altered.status, 1);
    assert.equal(altered.result.published, 3);
    assert.equal(altered.result.checked, 2);
    assert.ok(altered.result.issues.some((item: { reason: string }) => item.reason === 'threshold_checkpoint_unverified'));
    await storage.writeJson(path, checkpoint);

    // Import from scratch after all generations have passed through latest.
    // No checkpoints or history are copied. Retention cannot create a timely evaluation.
    const target = join(dir, 'delayed');
    const imported = createJsonStorage({ localDirectory: target, label: 'delayed', validate: () => true });
    for (const slot of new Set(generations.map(row => row.slot))) {
      const count = generations.filter(row => row.slot === slot).length;
      const out = execFileSync(process.execPath, [...process.execArgv, 'scripts/capture-alert-publications.ts',
        join(dir, 'private'), target, String(slot), join(dir, 'writer')], { encoding: 'utf8' });
      assert.deepEqual(JSON.parse(out), { slot, published: count, captured: count, issues: [] });
    }
    for (const { generated } of generations) {
      assert.deepEqual(await imported.readJson(audiencePath(generated)), audienceProof(generated, subscribers, audienceKey));
    }
    const delayed = await collectAlertCoverage(imported, catalog, start, 1, clock(), audienceKey);
    assert.equal(delayed.verified, 3);
    assert.equal(delayed.checked, 0);
    assert.equal(delayed.timely, 0);
    // Replay the operator command on an independent import. The observer
    // receives no clock argument. Only this synthetic child has a test clock.
    const history = (extra: string[] = []) => {
      const hour = new Date(start).toISOString();
      const preload = 'data:text/javascript,' + encodeURIComponent('Date.now = () => ' + clock());
      const run = spawnSync(process.execPath, [...process.execArgv, '--import', preload, 'scripts/observe-alert-generation.ts',
        '--history', target, hour, hour, ...extra], { encoding: 'utf8', windowsHide: true });
      assert.ok(!run.stderr.includes(target) && !run.stdout.includes('manifest'));
      return { status: run.status, result: run.stdout && JSON.parse(run.stdout) };
    };
    const lock = join(target, '.observe-generation.lock');
    await mkdir(lock);
    assert.equal(history().status, 3);
    await rmdir(lock);
    assert.equal(history(['unexpected']).status, 2);
    const late = history();
    assert.equal(late.status, 1);
    assert.equal(late.result.timely, false);
    assert.equal(late.result.routes, rivers.length);
    assert.deepEqual(history(), late);
    const recovered = await collectAlertCoverage(imported, catalog, start, 1, clock(), audienceKey);
    assert.equal(recovered.historyHours, 1);
    assert.ok(recovered.issues.some(issue => issue.reason === 'history_late'));
    assert.equal(recovered.checked, 0);
    console.log(JSON.stringify({ mode: 'synthetic', routes: rivers.length, generations,
      delayed: { verified: delayed.verified, checked: delayed.checked, timely: delayed.timely }, ...report }, null, 2));
    assert.equal(report.published, 3);
    assert.equal(report.checked, 3);
    assert.equal(report.timely, 3);
    assert.equal(report.historyHours, 1);
    assert.equal(report.totals?.evaluated, 3 * rivers.length);
    assert.equal(report.totals?.accepted, 0);
    assert.equal(report.wouldSend, 1);
    assert.equal(report.totals?.receipts, 0);
    assert.equal(report.totals?.unresolved, 0);
    assert.equal(report.totals?.failed, 0);
    assert.deepEqual(report.issues, []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error('Offline publication verification failed', error); process.exitCode = 1; });
