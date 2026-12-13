import { listRiverAlertEvents } from './alerts';
import { listAreaNotificationEvents } from './area-notifications';

// The two workers use the same pair of histories. Never infer unique
// ownership from just one channel if reading the other failed.
export async function readReceiptLedgers() {
  const [river, area] = await Promise.all([listRiverAlertEvents(), listAreaNotificationEvents()]);
  return { river, area };
}
