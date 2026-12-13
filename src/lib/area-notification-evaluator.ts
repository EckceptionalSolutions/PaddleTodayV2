import { currentCallBlocker, DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS } from './alert-policy';
import { allowPush, pushPolicy } from './alert-push-policy';
import { AlertNotSent } from './alert-delivery';
import {
  routeWindowRestriction,
  distanceMiles,
  estimateTravelMinutes,
  type RiverSummaryApiItem,
  type WeekendSummaryApiItem,
} from '@paddletoday/api-contract';
import {
  appendAreaNotificationEvent, duplicateAreaDestinations, finishAreaDeliveries, isAreaNotificationsEnabled,
  type RecordedAreaDelivery,
  listAreaNotificationEvents, listAreaNotificationSubscriptions, sameAreaDecision,
  updateAreaNotificationSubscription, type AreaAttempt, type AreaNotificationSubscription,
} from './area-notifications';
import { alertDeliveryMethod, listRiverAlertEvents, listRiverAlerts, observeAlertPublication } from './alerts';
import { claimPushRoutes } from './push-claims';
import { areaDryRun, areaNotificationDeliveryKey, sendAreaNotificationPush } from './area-notification-push';
import { openAreaAlertBoards } from './river-snapshots';

type Boards = Awaited<ReturnType<typeof openAreaAlertBoards>>;
type DeliveryWindow = { subscription: AreaNotificationSubscription; weekend: boolean; windowKey: string };
type Stats = Awaited<ReturnType<typeof evaluateAreaNotifications>>;

const todayHours = { start: 7, end: 16 };
const weekendHours = { Thu: { start: 15, end: 20 }, Fri: { start: 7, end: 12 } };

function deliveryHours(weekend: boolean, now: Date, timeZone: string) {
  if (!weekend) return todayHours;
  const day = localWeekday(now, timeZone);
  return day === 'Thu' || day === 'Fri' ? weekendHours[day] : null;
}

function deliveryWindow(subscription: AreaNotificationSubscription, weekend: boolean, now: Date) {
  if (!subscription.isActive || !subscription.expoPushToken.trim()) return null;
  const zone = subscription.timeZone;
  if (weekend ? !subscription.weekendEnabled : !subscription.todayEnabled) return null;
  const hours = deliveryHours(weekend, now, zone);
  if (!hours) return null;
  const hour = localHourFor(now, zone);
  if (hour < hours.start || hour >= hours.end) return null;
  if (weekend) {
    const key = weekendKey(now, zone);
    return subscription.lastWeekendKey === key ? null : key;
  }
  const key = localDateKey(now, zone);
  return hasTodayNotificationForWindow(subscription, key) ? null : key;
}

function fresh(generatedAt: string, now: Date) {
  const age = now.getTime() - Date.parse(generatedAt);
  return age >= -300_000 && age <= DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS;
}

// The OS controls presentation. Bound provider retention by the shortest
// remaining evidence lifetime, local sending window and 30 minutes.
function providerExpiration(job: DeliveryWindow, at: Date, generatedAt: string, routes: Array<{ winterValidUntil?: string }>) {
  const timeZone = job.subscription.timeZone;
  const hours = deliveryHours(job.weekend, at, timeZone);
  if (!hours) return 0;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23',
    hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at);
  const part = (type: string) => Number(parts.find(p => p.type === type)?.value);
  const remaining = (hours.end - part('hour')) * 3600 - part('minute') * 60 - part('second');
  let expiry = Math.min(at.getTime() + 30 * 60_000, at.getTime() + remaining * 1000,
    Date.parse(generatedAt) + DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS);
  for (const row of routes) {
    if (row.winterValidUntil != null) expiry = Math.min(expiry, Date.parse(row.winterValidUntil));
  }
  return Math.floor(expiry / 1000);
}

function save({ subscription, weekend }: DeliveryWindow, attempt: AreaAttempt, sentAt?: string) {
  return updateAreaNotificationSubscription(subscription.id, weekend
    ? { weekendAttempt: attempt, ...(sentAt && { lastWeekendSentAt: sentAt, lastWeekendKey: attempt.window }) }
    : { todayAttempt: attempt, ...(sentAt && { lastTodaySentAt: sentAt }) },
  new Date().toISOString(), subscription);
}

export async function evaluateAreaNotifications(args: { now?: Date } = {}) {
  const stats = { enabled: isAreaNotificationsEnabled(), pushMode: pushPolicy().mode, pushHeld: 0, pushDeferred: 0, evaluated: 0, sent: 0, accepted: 0,
    simulated: 0, recovered: 0, uncertain: 0, unavailable: 0, failures: 0, skipped: 0 };
  if (!stats.enabled) return stats;
  const clock = () => args.now ?? new Date();
  const subscriptions = await listAreaNotificationSubscriptions({ activeOnly: true });
  stats.evaluated = subscriptions.length;
  const duplicates = duplicateAreaDestinations(subscriptions);
  const windows: DeliveryWindow[] = [];
  let events: ReturnType<typeof listAreaNotificationEvents> | undefined;
  const dry = areaDryRun();
  for (const subscription of subscriptions) {
    if (duplicates.has(subscription.expoPushToken.trim())) {
      stats.failures++;
      continue;
    }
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
  // The threshold worker appends its event before marking a pending attempt
  // recorded. Read in this order so the two reads cannot miss both states.
  const alerts = await listRiverAlerts();
  const events = await listRiverAlertEvents();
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
  if (previous && (previous.window > windowKey || (previous.window === windowKey &&
      Date.parse(previous.generatedAt) >= Date.parse(generatedAt)))) {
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
  if (!dry && !allowPush(generatedAt, now)) { stats.pushHeld++; return; }
  const notificationType = weekend ? 'weekend_outlook' as const : 'nearby_today' as const;
  const key = areaNotificationDeliveryKey({ subscription, notificationType, windowKey });
  const attempt: AreaAttempt = { key, window: windowKey, generatedAt, state: 'pending' };
  const routeSlugs = routes.map(route => route.river.slug);
  const claim = dry || weekend ? null : await claimPushRoutes(subscription.expoPushToken, routeSlugs, clock());
  if (!dry && !weekend && !claim) { stats.pushDeferred++; return; }
  let reserved: DeliveryWindow | undefined;
  const reject = () => dry || !reserved ? undefined : save(reserved, { ...attempt, state: 'rejected' });
  let handedOff = false;
  let recorded = false;
  try {
    const claimed = dry ? subscription : await save(job, attempt);
    if (!claimed) { stats.skipped++; return; }
    reserved = { ...job, subscription: claimed };
    const current = await boards.current(weekend);
    // A matching threshold push may be reserved or recorded during board
    // verification. Check that history before the final subscription read.
    const history = weekend || !current ? null : await routeHistory();
    const owned = !claim || await claim.current().catch(() => false);
    const roster = await listAreaNotificationSubscriptions({ activeOnly: true });
    const latest = roster.find(row => row.id === subscription.id);
    const conflict = roster.some(row => row !== latest &&
      row.expoPushToken.trim() === subscription.expoPushToken.trim());
    if (conflict) stats.failures++;
    const at = clock();
    if (!owned || (claim && at.getTime() >= claim.dispatchBy)) {
      stats.pushDeferred++;
      await reject();
      return;
    }
    if (conflict || !current || !fresh(generatedAt, at) || !latest || !sameAreaDecision(claimed, latest, weekend) ||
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
    handedOff = true;
    const delivery = await sendAreaNotificationPush({
      subscription, notificationType, windowKey, routeSlugs, generatedAt, expiration, ...message,
      forecasts: new Map(outlook.map(route => [route.river.slug, route.weekend])),
    });
    if (delivery.deliveryStatus === 'simulated') { handedOff = false; await reject(); stats.simulated++; return; }
    stats.accepted++;
    const sentAt = at.toISOString();
    await appendAreaNotificationEvent({ subscriptionId: subscription.id, registration: subscription.registration, notificationType,
      generatedAt, routeCount: routeSlugs.length, routeSlugs: [], title: '', body: '',
      sentAt, provider: delivery.provider, deliveryId: delivery.id, deliveryKey: key, deliveryStatus: delivery.deliveryStatus });
    recorded = true;
    stats.sent++;
    return { subscription: claimed, weekend, sentAt };
  } catch (error) {
    if (!handedOff || error instanceof AlertNotSent) { handedOff = false; await reject(); }
    else stats.uncertain++;
    throw error;
  } finally {
    if (claim && (!handedOff || recorded)) await claim.release().catch(() => { stats.failures++; });
  }
}

export function hasTodayNotificationForWindow(
  subscription: Pick<AreaNotificationSubscription, 'lastTodaySentAt' | 'timeZone'>,
  windowKey: string,
) {
  if (!subscription.lastTodaySentAt) return false;
  const sentAt = Date.parse(subscription.lastTodaySentAt);
  return Number.isFinite(sentAt) && localDateKey(new Date(sentAt), subscription.timeZone) === windowKey;
}

function hasRecentRouteAlert(
  subscription: AreaNotificationSubscription,
  routes: RiverSummaryApiItem[],
  alerts: Awaited<ReturnType<typeof listRiverAlerts>>,
  events: Awaited<ReturnType<typeof listRiverAlertEvents>>,
  now: Date,
) {
  const recentEventIds = new Set(events
    .filter((event) => event.deliveryMethod === 'push' && Date.parse(event.sentAt) >= now.getTime() - 2 * 60 * 60 * 1000)
    .map((event) => event.alertId));
  return alerts.some((alert) =>
    alert.isActive
    && alert.expoPushToken === subscription.expoPushToken
    && alertDeliveryMethod(alert) === 'push'
    && (recentEventIds.has(alert.id) || (alert.attempt?.state === 'pending' &&
      Date.parse(alert.attempt.reservedAt) >= now.getTime() - 2 * 60 * 60 * 1000))
    && routes.some((route) => route.river.slug === alert.riverSlug)
  );
}

export function eligibleTodayRoutes(rivers: RiverSummaryApiItem[], subscription: Pick<AreaNotificationSubscription, 'latitude' | 'longitude' | 'maxTravelMinutes'>, now = new Date()) {
  return rivers
    .filter((river) => !currentCallBlocker(river, 'good', now))
    .map((river) => ({ river, travelMinutes: travelMinutesFor(subscription, river.river.latitude, river.river.longitude) }))
    .filter((item) => item.travelMinutes <= subscription.maxTravelMinutes)
    .sort((left, right) => left.river.score === right.river.score
      ? left.travelMinutes - right.travelMinutes
      : right.river.score - left.river.score)
    .map((item) => item.river);
}

function coversWeekend({ forecastStartDate: start, forecastEndDate: end }: WeekendSummaryApiItem['weekend'], target?: string) {
  if (!start || !end || (target && start !== target)) return false;
  const saturday = new Date(start + 'T00:00:00Z');
  if (saturday.getUTCDay() !== 6 || saturday.toISOString().slice(0, 10) !== start) return false;
  // The Sunday night forecast period may end on Monday morning.
  return [1, 2].some(days => new Date(saturday.getTime() + days * 86_400_000).toISOString().slice(0, 10) === end);
}

export function eligibleWeekendRoutes(rivers: WeekendSummaryApiItem[], subscription: Pick<AreaNotificationSubscription, 'latitude' | 'longitude' | 'maxTravelMinutes'>, target?: string, now = new Date()) {
  return rivers
    .filter(row => row.weekend && coversWeekend(row.weekend, target))
    .filter(row => row.winterValidUntil == null || Date.parse(row.winterValidUntil) > now.getTime())
    .filter((river) => river.river.scoreEligibility !== 'planning')
    .filter(({ river, weekend }) => !routeWindowRestriction(river.slug, weekend.forecastStartDate, weekend.forecastEndDate))
    .filter((river) => river.weekend.rating === 'Strong' || river.weekend.rating === 'Good')
    .filter((river) => river.weekend.confidence === 'High' || river.weekend.confidence === 'Medium')
    .filter((river) => river.liveData?.overall === 'live')
    .map((river) => ({ river, travelMinutes: travelMinutesFor(subscription, river.river.latitude, river.river.longitude) }))
    .filter((item) => item.travelMinutes <= subscription.maxTravelMinutes)
    .sort((left, right) => left.river.weekend.score === right.river.weekend.score
      ? left.travelMinutes - right.travelMinutes
      : right.river.weekend.score - left.river.weekend.score)
    .map((item) => item.river);
}

function travelMinutesFor(subscription: Pick<AreaNotificationSubscription, 'latitude' | 'longitude'>, latitude: number, longitude: number) {
  return estimateTravelMinutes(distanceMiles(subscription.latitude, subscription.longitude, latitude, longitude));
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

function localDateKey(now: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function localHourFor(now: Date, timeZone: string) {
  const hour = new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', hour12: false }).format(now);
  return Number(hour === '24' ? '0' : hour);
}

function localWeekday(now: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(now);
}

function weekendKey(now: Date, timeZone: string) {
  const date = localDateKey(now, timeZone);
  const weekday = localWeekday(now, timeZone);
  const offsetToSaturday = ({ Sun: 6, Mon: 5, Tue: 4, Wed: 3, Thu: 2, Fri: 1, Sat: 0 } as Record<string, number>)[weekday] ?? 0;
  const [year, month, day] = date.split('-').map(Number);
  const saturday = new Date(Date.UTC(year, month - 1, day + offsetToSaturday));
  return saturday.toISOString().slice(0, 10);
}
