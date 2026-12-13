import { readReceiptLedgers } from './receipt-ledgers';
import { listRiverAlertEvents } from './alerts';
import { areaReceiptStore } from './area-notifications';
import { reconcileExpoPushReceipts, type ReceiptLookupOptions } from './expo-push-receipts';

export async function reconcileAreaNotificationPushReceipts(
  options: ReceiptLookupOptions = {}, ledgers = readReceiptLedgers(),
) {
  const { river, area } = await ledgers;
  const { deactivated, ...stats } = await reconcileExpoPushReceipts(async () => area, options, {
    otherEvents: river, refreshOther: listRiverAlertEvents,
    ...areaReceiptStore(),
    lookupError: 'Expo area receipt lookup failed',
  });
  return { ...stats, subscriptionsDeactivated: deactivated };
}
