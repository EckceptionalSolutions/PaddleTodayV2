import {
  isValidEmailAddress,
  type CreateRiverAlertResponse,
  type RiverAlertThreshold,
} from '@paddletoday/api-contract';

export { isValidEmailAddress };

export function alertThresholdLabel(value: RiverAlertThreshold) {
  return value === 'strong' ? 'Strong' : 'Good';
}

export function alertMutationMessage(
  response: CreateRiverAlertResponse,
  threshold: RiverAlertThreshold,
  deliveryMethod: 'email' | 'push' = 'email'
) {
  const thresholdLabel = alertThresholdLabel(threshold);
  const channel = deliveryMethod === 'push' ? 'phone' : 'email';
  const status = response.duplicate ? 'already saved' : response.reactivated ? 'saved again' : 'saved';
  return `${thresholdLabel} ${channel} alert ${status}. Delivery is unconfirmed.`;
}
