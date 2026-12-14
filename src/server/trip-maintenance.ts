import { runDeletionMaintenance } from './account-deletion';
import { tripStorage } from '../lib/trip-storage';

// Never log the storage error or URL. They may contain account data or a signature.
function scanFailureReason() {
  const sas = process.env.ACCOUNT_DATA_CONTAINER_SAS_URL;
  if (sas && URL.canParse(sas)) {
    const permissions = new URL(sas).searchParams.get('sp');
    if (permissions && !permissions.includes('l')) return 'missing-list-permission';
  }
  return 'unknown';
}

/** Every API instance may run this: mutations are conditional and jobs idempotent. */
export function startTripMaintenance() {
  if (process.env.TRIP_MAINTENANCE_ENABLED !== '1') return;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    const startedAt = Date.now();
    try {
      const stats = await runDeletionMaintenance();
      if (stats.retry || stats.failures) console.error('[account-deletion] retry needed', stats);
      else console.info('[account-deletion] checkpoint', stats);
    } catch { console.error('[account-deletion] scan failed', { reason: scanFailureReason() }); }
    try { await tripStorage().maintenance(); console.info('[trip-maintenance]', JSON.stringify({ status: 'completed', durationMs: Date.now() - startedAt })); }
    catch (e) { console.error('Trip maintenance needs retry', { type: e instanceof Error ? e.name : 'unknown' }); }
    finally { running = false; }
  };
  const timer = setInterval(() => void run(), 5 * 60 * 1000); timer.unref(); void run();
}
