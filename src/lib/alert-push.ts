import { DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS, requireAffirmativeAlert } from './alert-policy';
import type { RiverThresholdAlert } from './alerts';
import type { RiverDetailSnapshot } from './river-snapshots';
import { expoAcceptanceId, AlertNotSent, riverAlertDeliveryKey } from './alert-delivery';
import { requirePush } from './alert-push-policy';

const EXPO_PUSH_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_PUSH_TIMEOUT_MS = 10_000;

export async function sendRiverAlertPush(args: {
  alert: RiverThresholdAlert;
  snapshot: RiverDetailSnapshot;
  now?: Date;
  maxSnapshotAgeMs?: number;
}): Promise<{
  provider: 'expo';
  id: string;
  subject: string;
  deliveryKey: string;
  deliveryStatus: 'accepted';
}> {
  const now = args.now ?? new Date();
  requireAffirmativeAlert(args.snapshot, args.alert.threshold, now);
  // Delayed pushes must not outlive the evidence that authorized the crossing.
  const { generatedAt, result } = args.snapshot;
  const maxAge = Math.min(args.maxSnapshotAgeMs ?? DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS, DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS);
  const expiration = Math.floor(Math.min(
    Date.parse(generatedAt) + maxAge,
    Date.parse(result.generatedAt ?? generatedAt) + maxAge,
    result.winterValidUntil == null ? Infinity : Date.parse(result.winterValidUntil),
  ) / 1000);
  if (!(expiration * 1000 > now.getTime())) throw new AlertNotSent('Alert expired before provider dispatch');
  if (!args.alert.expoPushToken) {
    throw new AlertNotSent('Missing Expo push token for push alert.');
  }

  requirePush(generatedAt, now);
  const subject = subjectForAlert(args.alert, args.snapshot);
  const deliveryKey = riverAlertDeliveryKey(args.alert, args.snapshot);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), EXPO_PUSH_TIMEOUT_MS);
  let id: string;
  try {
    const response = await fetch(EXPO_PUSH_SEND_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'accept-encoding': 'gzip, deflate',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        to: args.alert.expoPushToken,
        expiration,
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
    if (response.status === 429) throw new AlertNotSent('Expo push send failed: HTTP 429');
    if (!response.ok) throw new Error(`Expo push send failed: HTTP ${response.status}`);
    // Headers alone do not settle a ticket. Bound the body read as well.
    id = expoAcceptanceId(await response.json());
  } finally {
    clearTimeout(timeout);
  }

  return {
    provider: 'expo',
    id,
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
