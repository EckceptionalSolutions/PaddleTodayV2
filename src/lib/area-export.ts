import { createHmac } from 'node:crypto';
import type { RiverAlertEvent, RiverThresholdAlert } from './alerts';
import { duplicateAreaDestinations, type AreaAttempt, type AreaNotificationSubscription } from './area-notifications';
import type { AreaMember } from './area-shadow';

const text = (value: unknown) => typeof value === 'string' && !!value.trim();
function timestamp(value: string) {
  const at = typeof value === 'string' ? Date.parse(value) : NaN;
  if (!Number.isSafeInteger(at) || at < 0) throw new Error('Invalid area history timestamp');
  return at;
}

function projectAttempt(attempt?: AreaAttempt) {
  if (attempt === undefined) return undefined;
  if (!attempt || !text(attempt.key) || !text(attempt.window) ||
      !['pending', 'rejected', 'recorded'].includes(attempt.state)) throw new Error('Invalid area attempt');
  timestamp(attempt.generatedAt);
  return { window: attempt.window, generatedAt: attempt.generatedAt, state: attempt.state };
}

// Only the private exporter sees destination, label and attempt identity.
// Bind them separately per mode so a Weekend change cannot cancel Today.
function bindings(row: AreaNotificationSubscription, audit: { generated: number; key: Uint8Array }) {
  const { generated, key } = audit;
  if (!Number.isSafeInteger(generated) || key.length !== 32 || typeof row.locationLabel !== 'string') {
    throw Error('Invalid area binding');
  }
  const token = (mode: 'today' | 'weekend', attempt?: AreaAttempt) => createHmac('sha256', key)
    .update(JSON.stringify(['area-routing-v1', generated, row.id, row.expoPushToken, row.locationLabel, mode, attempt?.key ?? null]))
    .digest('hex');
  return { today: token('today', row.todayAttempt), weekend: token('weekend', row.weekendAttempt) };
}

// The destination is a private join key only. Keep the latest signal for
// each route and let the observer apply its cutoff at actual evaluation time.
export function exportAreaRoster(subscriptions: readonly AreaNotificationSubscription[],
  alerts: readonly RiverThresholdAlert[], events: readonly RiverAlertEvent[],
  audit?: { generated: number; key: Uint8Array }): AreaMember[] {
  if (!Array.isArray(subscriptions) || !Array.isArray(alerts) || !Array.isArray(events)) {
    throw new Error('Missing area export');
  }
  const latest = new Map<string, number>();
  for (const event of events) {
    if (event.deliveryMethod !== 'push') continue;
    if (!text(event.alertId)) throw new Error('Invalid push event');
    // A failed receipt still represents a previous push in the live evaluator.
    latest.set(event.alertId, Math.max(latest.get(event.alertId) ?? 0, timestamp(event.sentAt)));
  }
  const history = new Map<string, Map<string, number>>();
  for (const alert of alerts) {
    if (typeof alert.isActive !== 'boolean') throw new Error('Invalid threshold export');
    const token = alert.expoPushToken;
    const method = alert.deliveryMethod ?? (token ? 'push' : 'email');
    if (!alert.isActive || method !== 'push' || !token) continue;
    if (!text(alert.id) || !text(alert.riverSlug)) throw new Error('Invalid threshold identity');
    let at = latest.get(alert.id);
    if (alert.attempt?.state === 'pending') at = Math.max(at ?? 0, timestamp(alert.attempt.reservedAt));
    if (at === undefined) continue;
    const routes = history.get(token) ?? new Map<string, number>();
    routes.set(alert.riverSlug, Math.max(routes.get(alert.riverSlug) ?? 0, at));
    history.set(token, routes);
  }

  const seen = new Set<string>(), zones = new Set<string>();
  const active: AreaMember[] = [];
  for (const row of subscriptions) {
    if (row.isActive === false) continue;
    const { id, registration, expoPushToken, timeZone, latitude, longitude, maxTravelMinutes,
      todayEnabled, weekendEnabled, lastTodaySentAt, lastWeekendKey } = row;
    if (row.isActive !== true || !text(id) || seen.has(id) || typeof expoPushToken !== 'string' ||
        (registration !== undefined && !text(registration)) || !text(timeZone) ||
        !Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) ||
        Math.abs(longitude) > 180 || !Number.isFinite(maxTravelMinutes) || maxTravelMinutes <= 0 ||
        typeof todayEnabled !== 'boolean' || typeof weekendEnabled !== 'boolean' ||
        (lastWeekendKey !== null && !text(lastWeekendKey))) throw new Error('Invalid area subscription');
    seen.add(id);
    if (!zones.has(timeZone)) {
      try { new Intl.DateTimeFormat('en-US', { timeZone }); }
      catch { throw new Error('Invalid area time zone'); }
      zones.add(timeZone);
    }
    if (lastTodaySentAt !== null) timestamp(lastTodaySentAt);
    const routeHistory = Array.from(history.get(expoPushToken) ?? [], ([slug, at]) => ({ slug, at }))
      .sort((a, b) => a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
    active.push({ id, registration, ...(audit && { bindings: bindings(row, audit) }), isActive: true, hasDestination: !!expoPushToken.trim(), timeZone, latitude,
      longitude, maxTravelMinutes, todayEnabled, weekendEnabled, lastTodaySentAt, lastWeekendKey, routeHistory,
      todayAttempt: projectAttempt(row.todayAttempt), weekendAttempt: projectAttempt(row.weekendAttempt) });
  }
  // Projection strips device identities, so the observer cannot detect a collision later.
  if (duplicateAreaDestinations(subscriptions).size) throw new Error('Conflicting active area destinations');
  return active;
}
