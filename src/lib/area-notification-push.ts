import { createHash } from 'node:crypto';
import { accessReasonCode, routeWindowRestriction, routeAccessBlocker, type AreaNotificationType, type WeekendSummaryApiItem } from '@paddletoday/api-contract';
import { requirePush } from './alert-push-policy';
import { expoAcceptanceId, AlertNotSent } from './alert-delivery';
import type { AreaNotificationSubscription } from './area-notifications';

const EXPO_PUSH_SEND_URL = 'https://exp.host/--/api/v2/push/send';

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
  forecasts?: ReadonlyMap<string, WeekendSummaryApiItem['weekend']>;
  generatedAt?: string;
  expiration: number;
}) {
  for (const slug of args.routeSlugs) {
    const window = args.forecasts?.get(slug);
    const current = routeAccessBlocker(slug, Date.now());
    const weekend = args.notificationType === 'weekend_outlook';
    const reason = weekend && current !== 'reported_blockage'
      ? routeWindowRestriction(slug, window?.forecastStartDate, window?.forecastEndDate)
      : current;
    if (reason) throw new AlertNotSent('Area alert blocked by ' + accessReasonCode(slug));
  }
  const deliveryKey = areaNotificationDeliveryKey(args);
  if (areaDryRun()) {
    console.log('[area-notifications] dry run', { notificationType: args.notificationType, count: args.routeSlugs.length });
    return { provider: 'log', id: null, deliveryKey, deliveryStatus: 'simulated' } as const;
  }
  if (!Number.isSafeInteger(args.expiration) || args.expiration <= 0) throw new AlertNotSent('Missing area push expiry');
  requirePush(args.generatedAt, new Date());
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
  const id = expoAcceptanceId(await response.json());
  return { provider: 'expo', id, deliveryKey, deliveryStatus: 'accepted' } as const;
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
