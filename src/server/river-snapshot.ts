import { beginAirStudy, recordAirStudy } from '../lib/winter-air-study';
import { workerPublicationJournal } from '../lib/snapshot-publication';
import { appendFileSync } from 'node:fs';
import { UsgsQuotaDeferred, usgsQuotaRemainingEstimate } from '../lib/usgs-quota';
import { getUpstreamTelemetry } from '../lib/http';
import { captureRiverSnapshots, getStoredRiverDetailSnapshot, scoreRoutesForSnapshot } from '../lib/river-snapshots';
import { flushWeatherFailureLogs } from '../lib/weather-error-logging';
import {
  assessUpstreamHealth,
  DEFAULT_UPSTREAM_HEALTH_THRESHOLDS,
} from '../lib/upstream-health';

async function main() {
  const publication = workerPublicationJournal(process.argv.slice(2), process.env);
  const scoreConcurrency = positiveInteger(process.env.RIVER_SCORE_CONCURRENCY, 24);
  const writeConcurrency = positiveInteger(process.env.RIVER_SNAPSHOT_WRITE_CONCURRENCY, 24);
  if (process.env.RIVER_SNAPSHOT_CONTAINER_SAS_URL) beginAirStudy(Date.now());
  const results = await scoreRoutesForSnapshot(scoreConcurrency, { recoverWeather: true });
  const remaining = usgsQuotaRemainingEstimate();
  if (remaining !== undefined) console.log(`[snapshots] USGS quota remaining estimate=${remaining} after scoring`);
  assertUpstreamHealth();
  const captured = await captureRiverSnapshots({ results, generatedAt: results[0].generatedAt, writeConcurrency, publication });
  const probeSlug = results[0].river.slug;

  if (process.env.RIVER_SNAPSHOT_CONTAINER_SAS_URL?.trim() && captured.storage !== 'blob') {
    throw new Error('RIVER_SNAPSHOT_CONTAINER_SAS_URL is configured, but snapshots were not written to Blob Storage.');
  }

  const probe = await getStoredRiverDetailSnapshot(probeSlug);
  if (!probe || probe.generatedAt !== captured.generatedAt) {
    throw new Error(
      `Snapshot write verification failed: the ${probeSlug} detail blob did not match the snapshot written by this run.`,
    );
  }

  console.log(
    `[snapshots] captured ${captured.routeCount} routes and ${captured.groupCount} groups at ${captured.generatedAt} using ${captured.storage} storage; readback verified; detailBlobs=${captured.detailBlobCount} detailLayout=${captured.detailLayout}`
  );

  // Optional measurement must never affect snapshot publication or readback.
  if (captured.storage === 'blob') {
    await recordAirStudy(results, captured.generatedAt).catch(() => {
      console.warn('[winter-air] skipped measurement after publication');
    });
  }

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `generated_at=${captured.generatedAt}\nroute_count=${captured.routeCount}\nprobe_slug=${probeSlug}\n`,
    );
  }
}

function assertUpstreamHealth() {
  const telemetry = getUpstreamTelemetry();
  const thresholds = {
    minimumOverallRequests: positiveInteger(
      process.env.UPSTREAM_MONITOR_MIN_REQUESTS,
      DEFAULT_UPSTREAM_HEALTH_THRESHOLDS.minimumOverallRequests,
    ),
    maximumOverallFailureRate: rate(
      process.env.UPSTREAM_MONITOR_MAX_FAILURE_RATE,
      DEFAULT_UPSTREAM_HEALTH_THRESHOLDS.maximumOverallFailureRate,
    ),
    minimumProviderRequests: positiveInteger(
      process.env.UPSTREAM_MONITOR_MIN_PROVIDER_REQUESTS,
      DEFAULT_UPSTREAM_HEALTH_THRESHOLDS.minimumProviderRequests,
    ),
    maximumProviderFailureRate: rate(
      process.env.UPSTREAM_MONITOR_MAX_PROVIDER_FAILURE_RATE,
      DEFAULT_UPSTREAM_HEALTH_THRESHOLDS.maximumProviderFailureRate,
    ),
    maximumProviderConsecutiveFailures: positiveInteger(
      process.env.UPSTREAM_MONITOR_MAX_CONSECUTIVE_FAILURES,
      DEFAULT_UPSTREAM_HEALTH_THRESHOLDS.maximumProviderConsecutiveFailures,
    ),
    ignoredProviders: csv(process.env.UPSTREAM_MONITOR_IGNORED_PROVIDERS),
  };
  const assessment = assessUpstreamHealth(telemetry, thresholds);

  console.log(
    `[snapshots] upstream requests=${telemetry.requests} failures=${telemetry.failures} (${percent(telemetry.failureRate)}) providers=${assessment.observedProviders}`,
  );
  for (const provider of telemetry.providers) {
    console.log(
      `[snapshots] upstream provider=${provider.provider} requests=${provider.requests} failures=${provider.failures} (${percent(provider.failureRate)}) consecutive=${provider.consecutiveFailures} retries=${provider.retries} rateLimited=${provider.rateLimitedResponses} timeouts=${provider.timeouts}`,
    );
  }

  if (!assessment.ok) {
    throw new Error(
      `Upstream health gate failed: ${assessment.issues.join('; ')}. Existing production snapshots were preserved.`,
    );
  }
}

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function rate(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : fallback;
}

function csv(value: string | undefined) {
  return value
    ?.split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function percent(value: number) {
  return `${Math.round(value * 1000) / 10}%`;
}

main().finally(flushWeatherFailureLogs).catch((error) => {
  if (error instanceof UsgsQuotaDeferred && process.env.GITHUB_OUTPUT) {
    console.warn('[snapshots] manual capture deferred:', error.message);
    appendFileSync(process.env.GITHUB_OUTPUT, 'status=deferred\n');
    return;
  }
  console.error('[snapshots] refresh failed', error);
  process.exitCode = 1;
});
