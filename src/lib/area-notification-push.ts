import { createHash } from 'node:crypto';
import { AlertNotSent } from './alert-delivery';
import type { AreaNotificationType } from '@paddletoday/api-contract';
import type { AreaNotificationSubscription } from './area-notifications';

const EXPO_PUSH_SEND_URL = 'https://exp.host/--/api/v2/push/send';

interface ExpoPushResponse {
  data?: { status?: 'ok' | 'error'; id?: string; message?: string; details?: { error?: string } };
}

export function areaDryRun() {
  return String(process.env.AREA_NOTIFICATIONS_DRY_RUN || '').trim().toLowerCase() === 'true';
}

export async function sendAreaNotificationPush(args: {
  subscription: AreaNotificationSubscription;
  notificationType: AreaNotificationType;
  routeSlugs: string[];
  title: string;
  body: string;
  windowKey: string;
  expiration: number;
}) {
  const deliveryKey = areaNotificationDeliveryKey(args);
  if (areaDryRun()) {
    console.log('[area-notifications] dry run', { notificationType: args.notificationType, count: args.routeSlugs.length });
    return { provider: 'log', id: null, deliveryKey, deliveryStatus: 'simulated' } as const;
  }
  if (!Number.isSafeInteger(args.expiration) || args.expiration <= 0) throw new AlertNotSent('Missing area push expiry');
  const url = args.routeSlugs.length === 1
    ? `/river/${args.routeSlugs[0]}`
    : args.notificationType === 'weekend_outlook' ? '/weekend' : '/';
  const response = await fetch(EXPO_PUSH_SEND_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      accept: 'application/json',
      'accept-encoding': 'gzip, deflate',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      to: args.subscription.expoPushToken,
      expiration: args.expiration,
      title: args.title,
      body: args.body,
      data: {
        url,
        notificationType: args.notificationType,
        areaSubscriptionId: args.subscription.id,
        deliveryKey,
      },
      sound: 'default',
      priority: 'default',
      channelId: 'nearby-opportunities',
    }),
  });
  if (response.status === 429) throw new AlertNotSent('Expo rate limited area notification');
  if (!response.ok) throw new Error(`Expo area notification send failed: HTTP ${response.status}`);
  const payload = (await response.json()) as ExpoPushResponse;
  const ticket = payload.data;
  if (ticket?.status === 'error') throw new AlertNotSent('Expo rejected area notification');
  if (ticket?.status !== 'ok' || typeof ticket.id !== 'string' || !ticket.id.trim()) throw new Error('Expo area notification send failed: missing acceptance ticket id.');
  return { provider: 'expo', id: ticket.id, deliveryKey, deliveryStatus: 'accepted' } as const;
}

export function areaNotificationDeliveryKey(args: {
  subscription: Pick<AreaNotificationSubscription, 'id'>;
  notificationType: AreaNotificationType;
  windowKey: string;
}) {
  return createHash('sha256')
    .update(`${args.subscription.id}|${args.notificationType}|${args.windowKey}`)
    .digest('hex')
    .slice(0, 40);
}
