import { currentCallBlocker, DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS } from './alert-policy';
import {
  flowCheckExpired, type FlowGuard, routeWindowRestriction,
  distanceMiles,
  estimateTravelMinutes,
  type RiverSummaryApiItem,
  type WeekendSummaryApiItem,
} from '@paddletoday/api-contract';
import type { AreaAttempt, AreaNotificationSubscription } from './area-notifications';

type WindowSettings = Pick<AreaNotificationSubscription, 'isActive' | 'timeZone' | 'todayEnabled' | 'weekendEnabled' |
  'lastWeekendKey' | 'lastTodaySentAt'>;

export function blockedAttempt(previous: Omit<AreaAttempt, 'key'> | undefined, windowKey: string, generatedAt: string) {
  return !!previous && (previous.window > windowKey || (previous.window === windowKey &&
    (previous.state !== 'rejected' || Date.parse(previous.generatedAt) >= Date.parse(generatedAt))));
}

export const recentRouteCutoff = (at: Date) => at.getTime() - 2 * 60 * 60 * 1000;

const todayHours = { start: 7, end: 16 };
const weekendHours = { Thu: { start: 15, end: 20 }, Fri: { start: 7, end: 12 } };

function deliveryHours(weekend: boolean, now: Date, timeZone: string) {
  if (!weekend) return todayHours;
  const day = localWeekday(now, timeZone);
  return day === 'Thu' || day === 'Fri' ? weekendHours[day] : null;
}

export function areaWindow(subscription: WindowSettings, weekend: boolean, now: Date, hasDestination: boolean) {
  if (!subscription.isActive || !hasDestination) return null;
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

export function fresh(generatedAt: string, now: Date) {
  const age = now.getTime() - Date.parse(generatedAt);
  return age >= -300_000 && age <= DEFAULT_ALERT_MAX_SNAPSHOT_AGE_MS;
}

// The OS controls presentation. Bound provider retention by the shortest
// remaining evidence lifetime, local sending window and 30 minutes.
export function providerExpiration(job: { subscription: Pick<WindowSettings, 'timeZone'>; weekend: boolean },
  at: Date, generatedAt: string, routes: Array<{ winterValidUntil?: string; flowGuard?: FlowGuard }>) {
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
    if (row.flowGuard) expiry = Math.min(expiry, Date.parse(row.flowGuard.validUntil));
    if (row.winterValidUntil != null) expiry = Math.min(expiry, Date.parse(row.winterValidUntil));
  }
  return Math.floor(expiry / 1000);
}

export function hasTodayNotificationForWindow(
  subscription: Pick<AreaNotificationSubscription, 'lastTodaySentAt' | 'timeZone'>,
  windowKey: string,
) {
  if (!subscription.lastTodaySentAt) return false;
  const sentAt = Date.parse(subscription.lastTodaySentAt);
  return Number.isFinite(sentAt) && localDateKey(new Date(sentAt), subscription.timeZone) === windowKey;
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
    .filter(row => !flowCheckExpired(row, now.getTime()))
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
