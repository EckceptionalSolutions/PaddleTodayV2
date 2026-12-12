import { createHash } from 'node:crypto';
import type { RiverThresholdAlert } from './alerts';
import type { RiverDetailSnapshot } from './river-snapshots';

// Only pre-dispatch failures and explicit provider rejections can be retried.
// A timeout, server error or malformed success response has an unknown outcome.
export class AlertNotSent extends Error {}

export function riverAlertDeliveryKey(
  alert: Pick<RiverThresholdAlert, 'id' | 'threshold'>,
  snapshot: Pick<RiverDetailSnapshot, 'generatedAt'>
) {
  const digest = createHash('sha256')
    .update(`${alert.id}|${alert.threshold}|${snapshot.generatedAt}`)
    .digest('hex')
    .slice(0, 32)
    .split('');

  digest[12] = '5';
  digest[16] = ((Number.parseInt(digest[16] ?? '0', 16) & 0x3) | 0x8).toString(16);
  const value = digest.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

interface ExpoPushTicket {
  status?: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

// Each request targets one device. Only a definite rejection releases the
// reservation. Never include raw provider messages or tokens in errors.
export function expoAcceptanceId(payload: { data?: ExpoPushTicket | ExpoPushTicket[]; errors?: unknown }) {
  if (payload?.errors != null && (!Array.isArray(payload.errors) || payload.errors.length)) {
    throw new Error('Expo push send failed: conflicting response.');
  }
  const data = payload?.data;
  if (Array.isArray(data) && data.length !== 1) {
    throw new Error('Expo push send failed: ambiguous ticket count.');
  }
  const ticket = Array.isArray(data) ? data[0] : data;
  if (ticket?.status === 'error' && ticket.id === undefined) {
    const config = ticket.details?.error === 'InvalidCredentials' || /FCM server key/i.test(ticket.message ?? '');
    throw new AlertNotSent(config ? 'push_configuration' : 'push_rejected');
  }
  if (ticket?.status !== 'ok' || ticket.details?.error != null || typeof ticket.id !== 'string' || !ticket.id.trim()) {
    throw new Error('Expo push send failed: missing acceptance ticket id.');
  }
  return ticket.id;
}
