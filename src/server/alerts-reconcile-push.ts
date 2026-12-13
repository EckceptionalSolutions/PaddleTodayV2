import { reconcileRiverAlertPushReceipts } from '../lib/alert-push-receipts';
import { reconcileAreaNotificationPushReceipts } from '../lib/area-notification-push-receipts';
import { ReceiptLookupError } from '../lib/expo-push-receipts';
import { readReceiptLedgers } from '../lib/receipt-ledgers';

async function main() {
  const ledgers = readReceiptLedgers();
  const results = await Promise.allSettled([
    reconcileRiverAlertPushReceipts({}, ledgers),
    reconcileAreaNotificationPushReceipts({}, ledgers),
  ]);
  for (const [index, result] of results.entries()) {
    const channel = index === 0 ? 'alerts' : 'area-notifications';
    if (result.status === 'rejected') {
      const category = result.reason instanceof ReceiptLookupError ? result.reason.category : 'storage_or_worker';
      console.error(`[${channel}] push receipt reconciliation failed (${category})`);
      process.exitCode = 1;
      continue;
    }
    const stats = result.value;
    if (stats.failed || stats.expired || stats.missing) process.exitCode = 1;
    const disabled = 'alertsDeactivated' in stats ? stats.alertsDeactivated : stats.subscriptionsDeactivated;
    console.log(
      `[${channel}] push receipts pending ${stats.pending}, checked ${stats.checked}, provider receipt ok ${stats.delivered}, failed ${stats.failed}, configuration failures ${stats.configurationFailures}, missing ${stats.missing} (ambiguous ${stats.ambiguous}), expired ${stats.expired}, deactivated ${disabled}`
    );
  }
}

main().catch(() => {
  console.error('[alerts] push receipt reconciliation failed');
  process.exitCode = 1;
});
