import { readReceiptLedgers } from './receipt-ledgers';
import { listAreaNotificationEvents } from './area-notifications';
import { riverReceiptStore } from './alerts';
import { reconcileExpoPushReceipts, type ReceiptLookupOptions } from './expo-push-receipts';

export async function reconcileRiverAlertPushReceipts(
  options: ReceiptLookupOptions = {}, ledgers = readReceiptLedgers(),
) {
  const { river, area } = await ledgers;
  const { deactivated, ...stats } = await reconcileExpoPushReceipts(async () => river, options, {
    otherEvents: area, refreshOther: listAreaNotificationEvents,
    ...riverReceiptStore(),
    lookupError: 'Expo push receipt lookup failed',
  });
  return { ...stats, alertsDeactivated: deactivated };
}
