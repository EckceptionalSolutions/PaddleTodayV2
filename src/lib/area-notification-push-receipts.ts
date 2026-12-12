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
      if (!subscription?.isActive || event.registration !== subscription.registration) return false;
      const updated = await updateAreaNotificationSubscription(subscription.id, { isActive: false }, updatedAt, subscription);
      if (!updated) return false;
      return true;
    },
  });
  return { ...stats, subscriptionsDeactivated: deactivated };
}
