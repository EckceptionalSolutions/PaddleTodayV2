import { areaReceiptStore, listAreaNotificationEvents } from './area-notifications';
import { reconcileExpoPushReceipts, type ReceiptLookupOptions } from './expo-push-receipts';

export async function reconcileAreaNotificationPushReceipts(options: ReceiptLookupOptions = {}) {
  const { deactivated, ...stats } = await reconcileExpoPushReceipts(listAreaNotificationEvents, options, {
    ...areaReceiptStore(),
    lookupError: 'Expo area receipt lookup failed',
  });
  return { ...stats, subscriptionsDeactivated: deactivated };
}
