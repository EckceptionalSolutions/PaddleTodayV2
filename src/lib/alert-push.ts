import { requireAffirmativeAlert } from './alert-policy';
import type { RiverThresholdAlert } from './alerts';
import type { RiverDetailSnapshot } from './river-snapshots';
import { AlertNotSent, riverAlertDeliveryKey } from './alert-delivery';

const EXPO_PUSH_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_PUSH_TIMEOUT_MS = 10_000;

interface ExpoPushTicket {
  status?: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: {
    error?: string;
  };
}

interface ExpoPushResponse {
  data?: ExpoPushTicket | ExpoPushTicket[];
}

export async function sendRiverAlertPush(args: {
  alert: RiverThresholdAlert;
  snapshot: RiverDetailSnapshot;
  now?: Date;
}): Promise<{
  provider: 'expo';
  id: string;
  subject: string;
  deliveryKey: string;
  deliveryStatus: 'accepted';
}> {
  requireAffirmativeAlert(args.snapshot, args.alert.threshold, args.now);
  if (!args.alert.expoPushToken) {
    throw new AlertNotSent('Missing Expo push token for push alert.');
  }

  const subject = subjectForAlert(args.alert, args.snapshot);
  const deliveryKey = riverAlertDeliveryKey(args.alert, args.snapshot);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), EXPO_PUSH_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(EXPO_PUSH_SEND_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'accept-encoding': 'gzip, deflate',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        to: args.alert.expoPushToken,
        title: subject,
        body: bodyForAlert(args.snapshot),
        data: {
          url: `/river/${args.alert.riverSlug}`,
          riverSlug: args.alert.riverSlug,
          alertId: args.alert.id,
          deliveryKey,
        },
        sound: 'default',
        priority: 'high',
        channelId: 'river-alerts',
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 429) throw new AlertNotSent('Expo push send failed: HTTP 429');
  if (!response.ok) {
    throw new Error(`Expo push send failed: HTTP ${response.status}`);
  }

  const payload = (await response.json()) as ExpoPushResponse;
  const ticket = Array.isArray(payload.data) ? payload.data[0] : payload.data;
  if (ticket?.status === 'error') {
    const config = ticket.details?.error === 'InvalidCredentials' || /FCM server key/i.test(ticket.message ?? '');
    throw new AlertNotSent(config ? 'push_configuration' : 'push_rejected');
  }
  if (ticket?.status !== 'ok' || !ticket.id) {
    throw new Error('Expo push send failed: missing acceptance ticket id.');
  }

  return {
    provider: 'expo',
    id: ticket.id,
    subject,
    deliveryKey,
    deliveryStatus: 'accepted',
  };
}

function subjectForAlert(alert: RiverThresholdAlert, snapshot: RiverDetailSnapshot) {
  return alert.threshold === 'strong'
    ? `${snapshot.result.river.name} is Strong today`
    : `${snapshot.result.river.name} is paddleable today`;
}

function bodyForAlert(snapshot: RiverDetailSnapshot) {
  return `${snapshot.result.score} ${snapshot.result.rating}. ${snapshot.result.gaugeBandLabel}`;
}
