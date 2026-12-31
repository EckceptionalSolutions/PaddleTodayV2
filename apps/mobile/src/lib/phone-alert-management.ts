import * as SecureStore from 'expo-secure-store';
import type { RiverAlertThreshold, UnsubscribeRiverAlertResponse } from '@paddletoday/api-contract';

type Permission = { alertId: string; token: string };
type Unsubscribe = (permission: Permission) => Promise<UnsubscribeRiverAlertResponse>;

function storageKey(slug: string, threshold: RiverAlertThreshold) {
  return 'paddletoday.phone-alert.' + slug + '.' + threshold;
}

// Never copy the management token to the preference index, a URL or analytics.
export async function rememberPhoneAlert(data: Record<string, unknown> | undefined | null) {
  if (!data) return;
  const { riverSlug, threshold, alertId, managementToken } = data;
  if (typeof riverSlug !== 'string' || !/^[a-z0-9-]+$/.test(riverSlug) ||
      (threshold !== 'good' && threshold !== 'strong') || typeof alertId !== 'string' || !alertId ||
      typeof managementToken !== 'string' || !managementToken) return;
  await SecureStore.setItemAsync(storageKey(riverSlug, threshold),
    JSON.stringify({ alertId, token: managementToken }), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY })
    .catch(() => { /* A subsequent alert can restore management access. */ });
}

export async function stopPhoneAlert(slug: string, threshold: RiverAlertThreshold, unsubscribe: Unsubscribe) {
  const key = storageKey(slug, threshold);
  const raw = await SecureStore.getItemAsync(key);
  if (!raw) return false;
  const permission: Permission = JSON.parse(raw);
  if (!permission?.alertId || !permission.token) return false;
  const result = await unsubscribe({ alertId: permission.alertId, token: permission.token });
  if (!result.ok || !(result.unsubscribed || result.alreadyInactive) ||
      result.alert.id !== permission.alertId || result.alert.riverSlug !== slug || result.alert.threshold !== threshold) {
    throw new Error('Unconfirmed alert cancellation');
  }
  await SecureStore.deleteItemAsync(key).catch(() => {});
  return true;
}
