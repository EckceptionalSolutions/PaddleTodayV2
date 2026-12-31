import { createHmac, timingSafeEqual } from 'node:crypto';

import type { RiverThresholdAlert } from './alerts';

export type RiverAlertLinkAction = 'unsubscribe';
type AlertLinkIdentity = Pick<RiverThresholdAlert, 'id' | 'email' | 'threshold' | 'createdAt' | 'registration' | 'deliveryMethod'>;

export function createRiverAlertActionToken(
  alert: AlertLinkIdentity,
  action: RiverAlertLinkAction = 'unsubscribe'
) {
  const secret = alertSigningSecret();
  return createHmac('sha256', secret).update(alertTokenPayload(alert, action)).digest('base64url');
}

export function verifyRiverAlertActionToken(
  alert: AlertLinkIdentity,
  token: string,
  action: RiverAlertLinkAction = 'unsubscribe'
) {
  if (!token) {
    return false;
  }

  const expected = createRiverAlertActionToken(alert, action);
  const left = Buffer.from(expected);
  const right = Buffer.from(token);

  if (left.length !== right.length) {
    return false;
  }

  return timingSafeEqual(left, right);
}

// Opt-out authority travels only with a new phone registration or a push to
// its recipient. A duplicate create request must not grant management rights.
export function phoneAlertManagementToken(alert: RiverThresholdAlert) {
  if (alert.deliveryMethod !== 'push' || !alert.isActive ||
      (process.env.NODE_ENV === 'production' && !process.env.ALERTS_SIGNING_SECRET?.trim())) return undefined;
  return createRiverAlertActionToken(alert);
}

export function riverAlertManageUrl(
  alert: AlertLinkIdentity & Pick<RiverThresholdAlert, 'riverSlug' | 'riverName'>,
  action: RiverAlertLinkAction = 'unsubscribe'
) {
  const siteUrl = process.env.SITE_URL || 'https://paddletoday.com';
  const url = new URL('/alerts/unsubscribe/', siteUrl);
  url.searchParams.set('alert', alert.id);
  url.searchParams.set('token', createRiverAlertActionToken(alert, action));
  url.searchParams.set('river', alert.riverName);
  url.searchParams.set('slug', alert.riverSlug);
  url.searchParams.set('threshold', alert.threshold);
  return url.toString();
}

function alertTokenPayload(
  alert: AlertLinkIdentity,
  action: RiverAlertLinkAction
) {
  const fields = [action, alert.id, alert.email.trim().toLowerCase(), alert.threshold, alert.createdAt];
  if (alert.deliveryMethod === 'push') fields.push('push', alert.registration ?? 'original');
  return fields.join('|');
}

function alertSigningSecret() {
  const configured = String(process.env.ALERTS_SIGNING_SECRET || '').trim();
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV !== 'production') {
    return 'paddletoday-dev-alert-signing-secret';
  }

  throw new Error('Missing ALERTS_SIGNING_SECRET for alert management links.');
}
