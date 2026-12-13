import { alertDeliveryPolicy, allowAlertDelivery, AlertNotSent } from './alert-delivery';

export function pushPolicy() {
  return alertDeliveryPolicy('push');
}

export function allowPush(generatedAt: string | undefined, now: Date) {
  return allowAlertDelivery('push', generatedAt, now);
}

// Recheck at the provider boundary, including calls outside the evaluators.
export function requirePush(generatedAt: string | undefined, now: Date) {
  if (!allowPush(generatedAt, now)) throw new AlertNotSent('Push delivery held');
}
