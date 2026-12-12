import { listRiverAlertEvents, riverReceiptStore } from './alerts';
import { reconcileExpoPushReceipts, type ReceiptLookupOptions } from './expo-push-receipts';

export async function reconcileRiverAlertPushReceipts(options: ReceiptLookupOptions = {}) {
  const { deactivated, ...stats } = await reconcileExpoPushReceipts(listRiverAlertEvents, options, {
    ...riverReceiptStore(),
    lookupError: 'Expo push receipt lookup failed',
  });
  return { ...stats, alertsDeactivated: deactivated };
}
