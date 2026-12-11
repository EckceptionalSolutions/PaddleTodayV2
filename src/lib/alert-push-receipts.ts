import {
  getRiverAlertById,
  listRiverAlertEvents,
  updateRiverAlert,
  updateRiverAlertEvent,
} from './alerts';
import { reconcileExpoPushReceipts, type ReceiptLookupOptions } from './expo-push-receipts';

export async function reconcileRiverAlertPushReceipts(options: ReceiptLookupOptions = {}) {
  const { deactivated, ...stats } = await reconcileExpoPushReceipts(listRiverAlertEvents, options, {
    updateEvent: updateRiverAlertEvent,
    lookupError: 'Expo push receipt lookup failed',
    formatError: error => String(error).trim().slice(0, 500).trimEnd() || 'push_delivery_failed',
    async deactivate(event, updatedAt) {
      const alert = await getRiverAlertById(event.alertId);
      if (!alert?.isActive) return false;
      await updateRiverAlert(alert.id, { isActive: false, updatedAt });
      return true;
    },
  });
  return { ...stats, alertsDeactivated: deactivated };
}
