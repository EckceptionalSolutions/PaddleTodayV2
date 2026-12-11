import {
  getAreaNotificationSubscription,
  listAreaNotificationEvents,
  updateAreaNotificationEvent,
  updateAreaNotificationSubscription,
} from './area-notifications';
import { reconcileExpoPushReceipts, type ReceiptLookupOptions } from './expo-push-receipts';

export async function reconcileAreaNotificationPushReceipts(options: ReceiptLookupOptions = {}) {
  const { deactivated, ...stats } = await reconcileExpoPushReceipts(listAreaNotificationEvents, options, {
    updateEvent: updateAreaNotificationEvent,
    lookupError: 'Expo area receipt lookup failed',
    formatError: error => String(error).slice(0, 500),
    async deactivate(event, updatedAt) {
      const subscription = await getAreaNotificationSubscription(event.subscriptionId);
      if (!subscription?.isActive) return false;
      await updateAreaNotificationSubscription(subscription.id, { isActive: false }, updatedAt);
      return true;
    },
  });
  return { ...stats, subscriptionsDeactivated: deactivated };
}
