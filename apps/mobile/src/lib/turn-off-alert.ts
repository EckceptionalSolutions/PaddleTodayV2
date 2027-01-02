import { Platform } from 'react-native';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import { apiClient } from '../api/client';
import type { SavedRouteAlertRecord } from '../providers/alert-preferences-provider';
import { alertThresholdLabel } from './alerts';
import { stopPhoneAlert } from './phone-alert-management';

export async function turnOffPhoneAlert(alert: SavedRouteAlertRecord, remove: (alert: SavedRouteAlertRecord) => Promise<void>) {
  const { riverSlug, threshold } = alert;
  const label = alertThresholdLabel(threshold);
  try {
    const stopped = Platform.OS !== 'web' && await stopPhoneAlert(riverSlug, threshold, input => apiClient.unsubscribeRiverAlert(input));
    if (!stopped) {
      return (Platform.OS === 'web' ? 'Use the phone that received this alert to turn it off.'
        : 'Open the next ' + label + ' notification on this phone to enable removal, then return here.');
    }
    await remove(alert);
    return label + ' phone alert turned off.';
  } catch (error) {
    return (error instanceof PaddleTodayApiError && error.status === 401
      ? 'Open the latest notification on this phone to manage this alert.'
      : 'Could not confirm the change. Your saved choice is still here. Try again.');
  }
}
