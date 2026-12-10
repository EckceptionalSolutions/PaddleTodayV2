import { UsgsQuotaDeferred } from '../lib/usgs-quota';
import { captureHistorySnapshotForResults } from '../lib/history';
import { getAllRiverScores } from '../lib/rivers';
import { flushWeatherFailureLogs } from '../lib/weather-error-logging';

async function main() {
  const results = await getAllRiverScores({ failOnGaugeDeferral: true });
  const captured = await captureHistorySnapshotForResults({ results });
  console.log(
    `[history] captured ${captured.routeCount} routes for ${captured.date} ${captured.hour} using ${captured.storage} storage; dailyMode=${captured.dailySummaryMode} dailySummaryWrites=${captured.dailySummaryWrites} finalizedDays=${captured.finalizedDays}; storageLayout=${captured.storageLayout} hourlyBlobs=${captured.hourlyBlobWrites} dailyBlobs=${captured.dailyBlobWrites} layoutControlWrites=${captured.layoutControlBlobWrites} bucketReadbacks=${captured.bucketReadbacks}`
  );
}

main().finally(flushWeatherFailureLogs).catch((error) => {
  if (error instanceof UsgsQuotaDeferred) {
    console.warn('[history] capture deferred:', error.message);
    return;
  }
  console.error('[history] snapshot failed', error);
  process.exitCode = 1;
});
