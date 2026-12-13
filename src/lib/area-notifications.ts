import { disableInvalidRegistrations, receiptStore } from './expo-receipt-store';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  cleanBlobPath as cleanPathSegment,
  createJsonStorage,
  mutateJson,
  type JsonStorage,
} from './blob-storage';
import {
  isArrayOf,
  isBoolean,
  isNumber,
  isNullableString,
  isRecord,
  isString,
} from './json-guards';
import type { AreaNotificationType } from '@paddletoday/api-contract';

export const DEFAULT_AREA_NOTIFICATION_TRAVEL_MINUTES = 120;
export const AREA_NOTIFICATION_TYPES: AreaNotificationType[] = ['nearby_today', 'weekend_outlook'];

export interface AreaAttempt {
  key: string;
  window: string;
  generatedAt: string;
  state: 'pending' | 'rejected' | 'recorded';
}

export interface AreaNotificationSubscription {
  // Absent is the original registration. Rotate on replacement or reactivation
  // so a delayed receipt cannot deactivate a new destination.
  registration?: string;
  todayAttempt?: AreaAttempt;
  weekendAttempt?: AreaAttempt;
  id: string;
  expoPushToken: string;
  managementToken: string;
  latitude: number;
  longitude: number;
  locationLabel: string;
  maxTravelMinutes: number;
  timeZone: string;
  todayEnabled: boolean;
  weekendEnabled: boolean;
  isActive: boolean;
  lastTodaySentAt: string | null;
  lastWeekendSentAt: string | null;
  lastTodayEligibleSlugs: string[];
  lastWeekendKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AreaNotificationEvent {
  invalidationPending?: boolean;
  registration?: string;
  id: string;
  subscriptionId: string;
  notificationType: AreaNotificationType;
  // Legacy fields stay readable. New receipts keep only a count and generation.
  routeCount?: number;
  generatedAt?: string;
  routeSlugs: string[];
  title: string;
  body: string;
  sentAt: string;
  provider?: 'expo' | 'log';
  deliveryId?: string | null;
  deliveryKey?: string;
  deliveryStatus?: 'accepted' | 'delivered' | 'failed' | 'unresolved';
  deliveryUpdatedAt?: string;
  deliveryError?: string | null;
}

interface SubscriptionStore {
  subscriptions: AreaNotificationSubscription[];
}

interface EventStore {
  events: AreaNotificationEvent[];
}

export async function listAreaNotificationSubscriptions(args: { activeOnly?: boolean } = {}) {
  const roster = await areaNotificationStorage().readJson<SubscriptionStore>(subscriptionsBlobName());
  if (!roster && process.env.RIVER_ALERTS_REQUIRE_ROSTER === 'true') throw new Error('Missing subscriptions roster');
  const store = roster ?? { subscriptions: [] };
  return (args.activeOnly ? store.subscriptions.filter((item) => item.isActive) : store.subscriptions)
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

export async function getAreaNotificationSubscription(id: string) {
  const subscriptions = await listAreaNotificationSubscriptions();
  return subscriptions.find((item) => item.id === id) ?? null;
}

export class AreaSubscriptionConflict extends Error {
  constructor() { super('Nearby alert settings conflict'); }
}

// Never pick a winner from conflicting opt-ins. Keep the raw destinations
// in memory only, and keep all rows manageable so an opt-out can resolve it.
export function duplicateAreaDestinations(rows: readonly AreaNotificationSubscription[]) {
  const seen = new Set<string>(), conflicts = new Set<string>();
  for (const row of rows) {
    if (!row.isActive) continue;
    const token = row.expoPushToken.trim();
    if (!token) continue;
    if (seen.has(token)) conflicts.add(token);
    seen.add(token);
  }
  return conflicts;
}

export async function createOrUpdateAreaNotificationSubscription(args: {
  expoPushToken: string;
  latitude: number;
  longitude: number;
  locationLabel: string;
  maxTravelMinutes: number;
  timeZone: string;
  todayEnabled: boolean;
  weekendEnabled: boolean;
  now?: string;
}) {
  const now = args.now ?? new Date().toISOString();
  const storage = areaNotificationStorage();
  let result!: { subscription: AreaNotificationSubscription; created: boolean };
  await mutateJson({ storage, blobName: subscriptionsBlobName(), initial: { subscriptions: [] } as SubscriptionStore, mutate: (store) => {
    const fields = normalizedSubscriptionFields(args);
    if (!fields.expoPushToken || args.expoPushToken.trim().length > 320) throw new Error('Invalid nearby alert destination');
    const matches = store.subscriptions.filter(item => item.expoPushToken.trim() === fields.expoPushToken);
    const active = matches.filter(item => item.isActive);
    if (active.length > 1 || (!active.length && matches.length > 1)) throw new AreaSubscriptionConflict();
    const existing = active[0] ?? matches[0];
    if (existing) {
      if (!existing.isActive) existing.registration = randomUUID();
      Object.assign(existing, fields, { isActive: true, updatedAt: now });
      if (!isAreaNotificationSubscription(existing)) throw new Error('Invalid nearby alert update');
      result = { subscription: existing, created: false };
      return store;
    }

    const subscription: AreaNotificationSubscription = {
      id: `area_${randomUUID()}`,
      managementToken: randomUUID().replaceAll('-', ''),
      ...fields,
      isActive: true,
      lastTodaySentAt: null,
      lastWeekendSentAt: null,
      lastTodayEligibleSlugs: [],
      lastWeekendKey: null,
      createdAt: now,
      updatedAt: now,
    };
    if (!isAreaNotificationSubscription(subscription)) throw new Error('Invalid nearby alert registration');
    store.subscriptions.push(subscription);
    result = { subscription, created: true };
    return store;
  }});
  return result;
}

// The two windows can overlap. A Weekend claim must neither erase nor invalidate
// a Today claim. Compare delivery inputs and only the affected window.
export function sameAreaDecision(a: AreaNotificationSubscription, b: AreaNotificationSubscription, weekend: boolean) {
  const left = weekend ? a.weekendAttempt : a.todayAttempt;
  const right = weekend ? b.weekendAttempt : b.todayAttempt;
  return a.id === b.id && a.registration === b.registration && a.expoPushToken === b.expoPushToken && a.isActive === b.isActive &&
    a.timeZone === b.timeZone && a.latitude === b.latitude && a.longitude === b.longitude &&
    a.locationLabel === b.locationLabel && a.maxTravelMinutes === b.maxTravelMinutes &&
    left?.key === right?.key && left?.state === right?.state && left?.generatedAt === right?.generatedAt &&
    (weekend ? a.weekendEnabled === b.weekendEnabled && a.lastWeekendKey === b.lastWeekendKey
      : a.todayEnabled === b.todayEnabled && a.lastTodaySentAt === b.lastTodaySentAt);
}

export async function updateAreaNotificationSubscription(
  id: string,
  patch: Partial<Pick<AreaNotificationSubscription, 'expoPushToken' | 'latitude' | 'longitude' | 'locationLabel' | 'maxTravelMinutes' | 'timeZone' | 'todayEnabled' | 'weekendEnabled' | 'isActive' | 'lastTodaySentAt' | 'lastWeekendSentAt' | 'lastTodayEligibleSlugs' | 'lastWeekendKey' | 'todayAttempt' | 'weekendAttempt'>>,
  now = new Date().toISOString(),
  expected?: AreaNotificationSubscription,
): Promise<AreaNotificationSubscription | null> {
  const storage = areaNotificationStorage();
  let result: AreaNotificationSubscription | null = null;
  await mutateJson({ storage, blobName: subscriptionsBlobName(), skipUnchanged: true, initial: { subscriptions: [] } as SubscriptionStore, mutate: (store) => {
    // A failed conditional write can retry against a different winner.
    result = null;
    const subscription = store.subscriptions.find((item) => item.id === id);
    if (!subscription) return store;
    if (expected) {
      const next = patch.weekendAttempt ?? patch.todayAttempt;
      const current = patch.weekendAttempt ? subscription.weekendAttempt : subscription.todayAttempt;
      // A known non-send can safely close our own pending claim even after an
      // opt-out. Never apply a stale copy of the user's settings.
      const closing = next?.state === 'rejected' && current?.state === 'pending' &&
        current.key === next.key && current.generatedAt === next.generatedAt;
      if (!closing && !sameAreaDecision(subscription, expected, !!patch.weekendAttempt)) return store;
    }
    // Repeat the uniqueness check after each conditional-write retry. Never
    // transfer another record's history or revive a competing registration.
    const destination = (patch.expoPushToken ?? subscription.expoPushToken).trim();
    if (patch.expoPushToken !== undefined && (!destination || destination.length > 320)) {
      throw new Error('Invalid nearby alert destination');
    }
    const changed = destination !== subscription.expoPushToken.trim();
    const reactivating = patch.isActive && !subscription.isActive;
    if ((changed || reactivating) && store.subscriptions.some(row => row !== subscription &&
        row.expoPushToken.trim() === destination && (changed || row.isActive))) throw new AreaSubscriptionConflict();
    if (changed || reactivating) subscription.registration = randomUUID();
    Object.assign(subscription, patch, { updatedAt: now });
    if (patch.expoPushToken !== undefined) subscription.expoPushToken = destination;
    if (!isAreaNotificationSubscription(subscription)) throw new Error('Invalid nearby alert update');
    result = subscription;
    return store;
  }});
  return result;
}

export interface RecordedAreaDelivery {
  subscription: AreaNotificationSubscription;
  weekend: boolean;
  sentAt: string;
}

// Only durable tickets reach this step. A crash before the write leaves each
// pending claim recoverable from its own event. Do not replay user settings.
export async function finishAreaDeliveries(deliveries: RecordedAreaDelivery[]) {
  if (!deliveries.length) return 0;
  let unresolved = 0;
  await mutateJson({
    storage: areaNotificationStorage(), blobName: subscriptionsBlobName(), skipUnchanged: true,
    initial: { subscriptions: [] } as SubscriptionStore,
    mutate(store) {
      unresolved = 0;
      const rows = new Map(store.subscriptions.map(row => [row.id, row]));
      for (const { subscription, weekend, sentAt } of deliveries) {
        const row = rows.get(subscription.id);
        const expected = weekend ? subscription.weekendAttempt : subscription.todayAttempt;
        const claim = weekend ? row?.weekendAttempt : row?.todayAttempt;
        if (!row || !claim || !expected || expected.state !== 'pending' ||
            claim.key !== expected.key || claim.generatedAt !== expected.generatedAt ||
            claim.window !== expected.window || claim.state === 'rejected') {
          unresolved++;
          continue;
        }
        if (claim.state === 'recorded') continue; // A concurrent poll already repaired it.
        claim.state = 'recorded';
        if (weekend) {
          row.lastWeekendKey = claim.window;
          row.lastWeekendSentAt = sentAt;
        } else {
          row.lastTodaySentAt = sentAt;
        }
        row.updatedAt = new Date().toISOString();
      }
      return store;
    },
  });
  return unresolved;
}

export function verifyAreaNotificationManagementToken(
  subscription: Pick<AreaNotificationSubscription, 'id' | 'managementToken'>,
  token: string,
) {
  const expected = Buffer.from(createAreaNotificationManagementToken(subscription));
  const actual = Buffer.from(token);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function createAreaNotificationManagementToken(
  subscription: Pick<AreaNotificationSubscription, 'id' | 'managementToken'>,
) {
  return createHmac('sha256', areaNotificationSigningSecret())
    .update(`${subscription.id}|${subscription.managementToken}`)
    .digest('base64url');
}

export async function listAreaNotificationEvents() {
  const store = (await areaNotificationStorage().readJson<EventStore>(eventsBlobName())) ?? { events: [] };
  return store.events.sort((left, right) => left.sentAt.localeCompare(right.sentAt));
}

export async function appendAreaNotificationEvent(args: Omit<AreaNotificationEvent, 'id'>) {
  const storage = areaNotificationStorage();
  const event: AreaNotificationEvent = { id: `area_event_${randomUUID()}`, ...args };
  await mutateJson({ storage, blobName: eventsBlobName(), initial: { events: [] } as EventStore, skipUnchanged: true, mutate: (store) => {
    if (!store.events.some(row => row.id === event.id)) store.events.push(event);
    return store;
  }});
  return event;
}

export function areaReceiptStore() {
  const storage = areaNotificationStorage();
  return receiptStore<AreaNotificationEvent>(storage, eventsBlobName(), (events, updatedAt) =>
    disableInvalidRegistrations<SubscriptionStore>(storage, subscriptionsBlobName(), { subscriptions: [] },
      store => store.subscriptions,
      events.map(event => ({ id: event.subscriptionId, registration: event.registration })), updatedAt));
}

export async function updateAreaNotificationEvent(
  id: string,
  patch: Partial<Pick<AreaNotificationEvent, 'deliveryStatus' | 'deliveryUpdatedAt' | 'deliveryError'>>,
) {
  const storage = areaNotificationStorage();
  let result: AreaNotificationEvent | null = null;
  await mutateJson({ storage, blobName: eventsBlobName(), initial: { events: [] } as EventStore, mutate: (store) => {
    const event = store.events.find((item) => item.id === id);
    if (event) {
      Object.assign(event, patch);
      result = event;
    }
    return store;
  }});
  return result;
}

export function isAreaNotificationsEnabled() {
  const configured = String(process.env.AREA_NOTIFICATIONS_ENABLED ?? '').trim().toLowerCase();
  if (configured === 'true') return true;
  if (configured === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

function normalizedSubscriptionFields(args: Pick<AreaNotificationSubscription, 'expoPushToken' | 'latitude' | 'longitude' | 'locationLabel' | 'maxTravelMinutes' | 'timeZone' | 'todayEnabled' | 'weekendEnabled'>) {
  return {
    expoPushToken: args.expoPushToken.trim().slice(0, 320),
    latitude: roundCoordinate(args.latitude),
    longitude: roundCoordinate(args.longitude),
    locationLabel: args.locationLabel.trim().slice(0, 120),
    maxTravelMinutes: Math.round(args.maxTravelMinutes),
    timeZone: args.timeZone.trim().slice(0, 80),
    todayEnabled: args.todayEnabled,
    weekendEnabled: args.weekendEnabled,
  };
}

function roundCoordinate(value: number) {
  return Math.round(value * 100) / 100;
}

function areaNotificationStorage(): JsonStorage {
  return createJsonStorage({
    containerSasUrl: process.env.RIVER_ALERTS_CONTAINER_SAS_URL,
    requireBlobContainer: Boolean(process.env.RIVER_ALERTS_CONTAINER_SAS_URL) || process.env.RIVER_ALERTS_REQUIRE_ROSTER === 'true',
    localDirectory: process.env.RIVER_ALERTS_DIR || '.local',
    validate: (value) => isSubscriptionStore(value) || isEventStore(value),
    label: 'area notification storage',
    space: 0,
  });
}

function subscriptionsBlobName() {
  return `${cleanPathSegment(process.env.RIVER_ALERTS_BLOB_PREFIX || 'river-alerts')}/area-notifications/subscriptions.json`;
}

function eventsBlobName() {
  return `${cleanPathSegment(process.env.RIVER_ALERTS_BLOB_PREFIX || 'river-alerts')}/area-notifications/events.json`;
}

export function isSubscriptionStore(value: unknown): value is SubscriptionStore {
  return isRecord(value) && isArrayOf(value.subscriptions, isAreaNotificationSubscription);
}

function isEventStore(value: unknown): value is EventStore {
  return isRecord(value) && isArrayOf(value.events, isAreaNotificationEvent);
}

function validAttempt(value: unknown) {
  return value === undefined || (isRecord(value) && isString(value.key) && !!value.key &&
    isString(value.window) && /^\d{4}-\d{2}-\d{2}$/.test(value.window) &&
    isString(value.generatedAt) && Number.isFinite(Date.parse(value.generatedAt)) &&
    (value.state === 'pending' || value.state === 'rejected' || value.state === 'recorded'));
}

function isAreaNotificationSubscription(value: unknown): value is AreaNotificationSubscription {
  return (
    isRecord(value) &&
    isString(value.id) &&
    (value.registration === undefined || isString(value.registration)) &&
    validAttempt(value.todayAttempt) && validAttempt(value.weekendAttempt) &&
    isString(value.expoPushToken) &&
    isString(value.managementToken) &&
    isNumber(value.latitude) &&
    isNumber(value.longitude) &&
    isString(value.locationLabel) &&
    isNumber(value.maxTravelMinutes) &&
    isString(value.timeZone) &&
    isBoolean(value.todayEnabled) &&
    isBoolean(value.weekendEnabled) &&
    isBoolean(value.isActive) &&
    isNullableString(value.lastTodaySentAt) &&
    isNullableString(value.lastWeekendSentAt) &&
    Array.isArray(value.lastTodayEligibleSlugs) &&
    value.lastTodayEligibleSlugs.every(isString) &&
    isNullableString(value.lastWeekendKey) &&
    isString(value.createdAt) &&
    isString(value.updatedAt)
  );
}

function isAreaNotificationEvent(value: unknown): value is AreaNotificationEvent {
  return (
    isRecord(value) &&
    isString(value.id) &&
    (value.registration === undefined || isString(value.registration)) &&
    (value.invalidationPending === undefined || isBoolean(value.invalidationPending)) &&
    isString(value.subscriptionId) &&
    (value.notificationType === 'nearby_today' || value.notificationType === 'weekend_outlook') &&
    (value.routeCount === undefined || (isNumber(value.routeCount) && Number.isSafeInteger(value.routeCount) && value.routeCount >= 0)) &&
    (value.generatedAt === undefined || (isString(value.generatedAt) && Number.isFinite(Date.parse(value.generatedAt)))) &&
    Array.isArray(value.routeSlugs) &&
    value.routeSlugs.every(isString) &&
    isString(value.title) &&
    isString(value.body) &&
    isString(value.sentAt) &&
    (value.provider === undefined || value.provider === 'expo' || value.provider === 'log') &&
    (value.deliveryId === undefined || isNullableString(value.deliveryId)) &&
    (value.deliveryKey === undefined || isString(value.deliveryKey)) &&
    (value.deliveryStatus === undefined || value.deliveryStatus === 'accepted' || value.deliveryStatus === 'delivered' || value.deliveryStatus === 'failed' || value.deliveryStatus === 'unresolved') &&
    (value.deliveryUpdatedAt === undefined || isString(value.deliveryUpdatedAt)) &&
    (value.deliveryError === undefined || isNullableString(value.deliveryError))
  );
}

function areaNotificationSigningSecret() {
  const configured = String(process.env.ALERTS_SIGNING_SECRET || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV !== 'production') return 'paddletoday-dev-area-notification-secret';
  throw new Error('Missing ALERTS_SIGNING_SECRET for area notification management.');
}
