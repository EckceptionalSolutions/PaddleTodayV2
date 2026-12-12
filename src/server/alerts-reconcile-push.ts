import { reconcileRiverAlertPushReceipts } from '../lib/alert-push-receipts';
import { reconcileAreaNotificationPushReceipts } from '../lib/area-notification-push-receipts';

async function main() {
  const [stats, areaStats] = await Promise.all([
    reconcileRiverAlertPushReceipts(),
    reconcileAreaNotificationPushReceipts(),
  ]);
  if ([stats, areaStats].some(s => s.failed || s.expired || s.missing)) process.exitCode = 1;
  console.log(
    `[alerts] push receipts pending ${stats.pending}, checked ${stats.checked}, provider receipt ok ${stats.delivered}, failed ${stats.failed}, missing ${stats.missing}, expired ${stats.expired}, deactivated ${stats.alertsDeactivated}`
  );
  console.log(
    `[area-notifications] push receipts pending ${areaStats.pending}, checked ${areaStats.checked}, provider receipt ok ${areaStats.delivered}, failed ${areaStats.failed}, missing ${areaStats.missing}, expired ${areaStats.expired}, deactivated ${areaStats.subscriptionsDeactivated}`
  );
}

main().catch(() => {
  console.error('[alerts] push receipt reconciliation failed');
  process.exitCode = 1;
});
