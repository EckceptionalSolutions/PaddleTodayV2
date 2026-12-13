import { currentCallBlocker } from './alert-policy';
import { AlertNotSent } from './alert-delivery';
import type { RiverSummaryApiItem, WeekendSummaryApiItem } from '@paddletoday/api-contract';
import { areaWindow, blockedAttempt, eligibleTodayRoutes, eligibleWeekendRoutes, fresh, providerExpiration,
  recentRouteCutoff } from './area-notification-rules';
export { eligibleTodayRoutes, eligibleWeekendRoutes, hasTodayNotificationForWindow } from './area-notification-rules';
import {
  appendAreaNotificationEvent, finishAreaDeliveries, getAreaNotificationSubscription, isAreaNotificationsEnabled,
  type RecordedAreaDelivery,
  listAreaNotificationEvents, listAreaNotificationSubscriptions, sameAreaDecision,
  updateAreaNotificationSubscription, type AreaAttempt, type AreaNotificationSubscription,
} from './area-notifications';
import { listRiverAlertEvents, listRiverAlerts, observeAlertPublication } from './alerts';
import { areaDryRun, areaNotificationDeliveryKey, sendAreaNotificationPush } from './area-notification-push';
import { openAreaAlertBoards } from './river-snapshots';

type Boards = Awaited<ReturnType<typeof openAreaAlertBoards>>;
type DeliveryWindow = { subscription: AreaNotificationSubscription; weekend: boolean; windowKey: string };
type Stats = Awaited<ReturnType<typeof evaluateAreaNotifications>>;

function deliveryWindow(subscription: AreaNotificationSubscription, weekend: boolean, now: Date) {
  return areaWindow(subscription, weekend, now, !!subscription.expoPushToken.trim());
}

function save({ subscription, weekend }: DeliveryWindow, attempt: AreaAttempt, sentAt?: string) {
  return updateAreaNotificationSubscription(subscription.id, weekend
    ? { weekendAttempt: attempt, ...(sentAt && { lastWeekendSentAt: sentAt, lastWeekendKey: attempt.window }) }
    : { todayAttempt: attempt, ...(sentAt && { lastTodaySentAt: sentAt }) },
  new Date().toISOString(), subscription);
}

export async function evaluateAreaNotifications(args: { now?: Date } = {}) {
  const stats = { enabled: isAreaNotificationsEnabled(), evaluated: 0, sent: 0, accepted: 0,
    simulated: 0, recovered: 0, uncertain: 0, unavailable: 0, failures: 0, skipped: 0 };
  if (!stats.enabled) return stats;
  const clock = () => args.now ?? new Date();
  const subscriptions = await listAreaNotificationSubscriptions({ activeOnly: true });
  stats.evaluated = subscriptions.length;
  const windows: DeliveryWindow[] = [];
  let events: ReturnType<typeof listAreaNotificationEvents> | undefined;
  const dry = areaDryRun();
  for (const subscription of subscriptions) {
    for (const weekend of [false, true]) {
      try {
        const windowKey = deliveryWindow(subscription, weekend, clock());
        if (!windowKey) continue;
        const job = { subscription, weekend, windowKey };
        const attempt = weekend ? subscription.weekendAttempt : subscription.todayAttempt;
        if (attempt?.window === windowKey && attempt.state !== 'rejected') {
          // A crash after Expo acceptance must never cause a second push. A
          // durable ticket lets us finish the interrupted update without a send.
          if (attempt.state === 'pending') {
            events ??= listAreaNotificationEvents();
            const event = (await events).find(e => e.subscriptionId === subscription.id &&
              e.deliveryKey === attempt.key && e.provider === 'expo' && e.deliveryId);
            if (!event) stats.uncertain++;
            else if (!dry && await save(job, { ...attempt, state: 'recorded' }, event.sentAt)) stats.recovered++;
          }
          stats.skipped++;
          continue;
        }
        windows.push(job);
      } catch {
        stats.failures++;
      }
    }
  }
  if (!windows.length) return stats;
  const boards = await openAreaAlertBoards(windows.some(job => job.weekend));
  const isLatest = await observeAlertPublication(boards.generatedAt, clock(), dry).catch(() => null);
  if (!isLatest) {
    stats.unavailable += windows.length;
    return stats;
  }
  const guarded = { ...boards, current: async (weekend: boolean) => await boards.current(weekend) && await isLatest() };
  const recent = windows.some(job => !job.weekend) ? await routeHistory() : null;
  const completed: RecordedAreaDelivery[] = [];
  async function flush() {
    const batch = completed.splice(0);
    if (!batch.length) return;
    try {
      stats.failures += await finishAreaDeliveries(batch);
    } catch {
      // Tickets are durable. A later evaluation can repair every failed row.
      stats.failures += batch.length;
    }
  }
  for (const job of windows) {
    try {
      const recorded = await deliver(job, guarded, recent, clock, stats, dry);
      if (recorded) completed.push(recorded);
    } catch {
      stats.failures++;
    }
    if (completed.length >= 25) await flush();
  }
  await flush();
  return stats;
}

async function routeHistory() {
  const [alerts, events] = await Promise.all([listRiverAlerts(), listRiverAlertEvents()]);
  return { alerts, events };
}

async function deliver(job: DeliveryWindow, boards: Boards, recent: Awaited<ReturnType<typeof routeHistory>> | null,
  clock: () => Date, stats: Stats, dry: boolean) {
  const { subscription, weekend, windowKey } = job;
  const { generatedAt } = boards;
  const now = clock();
  if (!fresh(generatedAt, now) || (weekend && !boards.weekend)) {
    stats.unavailable++;
    return;
  }
  const previous = weekend ? subscription.weekendAttempt : subscription.todayAttempt;
  if (blockedAttempt(previous, windowKey, generatedAt)) {
    stats.skipped++;
    return;
  }
  const today = weekend ? [] : eligibleTodayRoutes(boards.today, subscription, now);
  const outlook = weekend ? eligibleWeekendRoutes(boards.weekend ?? [], subscription, windowKey, now) : [];
  const routes = weekend ? outlook : today;
  if (!routes.length || (!weekend && recent && hasRecentRouteAlert(subscription, today, recent.alerts, recent.events, now))) {
    stats.skipped++;
    return;
  }
  const notificationType = weekend ? 'weekend_outlook' as const : 'nearby_today' as const;
  const key = areaNotificationDeliveryKey({ subscription, notificationType, windowKey });
  const attempt: AreaAttempt = { key, window: windowKey, generatedAt, state: 'pending' };
  const claimed = dry ? subscription : await save(job, attempt);
  if (!claimed) { stats.skipped++; return; }
  const reserved = { ...job, subscription: claimed };
  const reject = () => dry ? undefined : save(reserved, { ...attempt, state: 'rejected' });
  let handedOff = false;
  try {
    const history = weekend ? null : await routeHistory();
    const current = await boards.current(weekend);
    const latest = await getAreaNotificationSubscription(subscription.id);
    const at = clock();
    if (!current || !fresh(generatedAt, at) || !latest || !sameAreaDecision(claimed, latest, weekend) ||
        !isAreaNotificationsEnabled() || deliveryWindow(latest, weekend, at) !== windowKey ||
        today.some(row => currentCallBlocker(row, 'good', at)) ||
        outlook.some(row => row.winterValidUntil != null && !(Date.parse(row.winterValidUntil) > at.getTime())) ||
        (history && hasRecentRouteAlert(subscription, today, history.alerts, history.events, at))) {
      stats.skipped++;
      if (!current || !fresh(generatedAt, at)) stats.unavailable++;
      await reject();
      return;
    }
    const expiration = providerExpiration(job, at, generatedAt, routes);
    if (!(expiration * 1000 > at.getTime())) {
      stats.skipped++;
      await reject();
      return;
    }
    if (dry) { stats.simulated++; return; }
    const message = weekend ? weekendMessage(subscription, outlook) : todayMessage(subscription, today);
    const routeSlugs = routes.map(route => route.river.slug);
    handedOff = true;
    const delivery = await sendAreaNotificationPush({ subscription, notificationType, windowKey, routeSlugs, expiration, ...message });
    if (delivery.deliveryStatus === 'simulated') { await reject(); stats.simulated++; return; }
    stats.accepted++;
    const sentAt = at.toISOString();
    await appendAreaNotificationEvent({ subscriptionId: subscription.id, registration: subscription.registration, notificationType,
      generatedAt, routeCount: routeSlugs.length, routeSlugs: [], title: '', body: '',
      sentAt, provider: delivery.provider, deliveryId: delivery.id, deliveryKey: key, deliveryStatus: delivery.deliveryStatus });
    stats.sent++;
    return { subscription: claimed, weekend, sentAt };
  } catch (error) {
    if (!handedOff || error instanceof AlertNotSent) await reject();
    else stats.uncertain++;
    throw error;
  }
}

function hasRecentRouteAlert(
  subscription: AreaNotificationSubscription,
  routes: RiverSummaryApiItem[],
  alerts: Awaited<ReturnType<typeof listRiverAlerts>>,
  events: Awaited<ReturnType<typeof listRiverAlertEvents>>,
  now: Date,
) {
  const recentEventIds = new Set(events
    .filter((event) => event.deliveryMethod === 'push' && Date.parse(event.sentAt) >= recentRouteCutoff(now))
    .map((event) => event.alertId));
  return alerts.some((alert) =>
    alert.isActive
    && alert.expoPushToken === subscription.expoPushToken
    && alert.deliveryMethod === 'push'
    && (recentEventIds.has(alert.id) || (alert.attempt?.state === 'pending' &&
      Date.parse(alert.attempt.reservedAt) >= recentRouteCutoff(now)))
    && routes.some((route) => route.river.slug === alert.riverSlug)
  );
}

function todayMessage(subscription: AreaNotificationSubscription, routes: RiverSummaryApiItem[]) {
  const count = routes.length;
  return count === 1
    ? { title: `${routes[0].river.name} looks good today`, body: `Conditions are lining up near ${subscription.locationLabel}.` }
    : { title: `${count} paddle-ready routes near ${subscription.locationLabel}`, body: `${routes[0].river.name} leads today’s nearby picks.` };
}

function weekendMessage(subscription: AreaNotificationSubscription, routes: WeekendSummaryApiItem[]) {
  const count = routes.length;
  return count === 1
    ? { title: `${routes[0].river.name} is shaping up for the weekend`, body: `See the latest outlook near ${subscription.locationLabel}.` }
    : { title: `${count} routes near ${subscription.locationLabel} look good this weekend`, body: `${routes[0].river.name} leads the weekend outlook.` };
}
