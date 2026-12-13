import { disableInvalidRegistrations, receiptStore } from './expo-receipt-store';
import { randomUUID } from 'node:crypto';
import { normalizeEmailAddress } from '@paddletoday/api-contract';
import {
  cleanBlobPath as cleanPathSegment,
  createJsonStorage,
  mutateJson,
  type JsonStorage,
} from './blob-storage';
import { isArrayOf, isBoolean, isNullableString, isNumber, isOneOf, isRecord, isString } from './json-guards';

const DEFAULT_ALERTS_DIR = '.local';

export type RiverAlertThreshold = 'good' | 'strong';
export type RiverAlertType = 'river_threshold';
export type RiverAlertState = 'below_threshold' | 'at_or_above_threshold';
export type RiverAlertDeliveryMethod = 'email' | 'push';

// Persist only the delivery key and timing, never another copy of a destination.
// A pending attempt may have reached the provider even if no ticket was saved.
export interface DeliveryAttempt {
  key: string;
  generatedAt: string;
  reservedAt: string;
  state: 'pending' | 'recorded' | 'rejected' | 'released';
}

export interface RiverThresholdAlert {
  // Absence denotes the original registration. Rotate on every fresh opt-in.
  registration?: string;
  attempt?: DeliveryAttempt;
  decisionGeneration?: string;
  id: string;
  email: string;
  expoPushToken: string | null;
  deliveryMethod: RiverAlertDeliveryMethod;
  type: RiverAlertType;
  riverId: string | null;
  riverSlug: string;
  riverName: string;
  riverReach: string;
  threshold: RiverAlertThreshold;
  isActive: boolean;
  lastState: RiverAlertState;
  belowSince?: string | null;
  lastTriggeredAt: string | null;
  lastEvaluatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RiverAlertEvent {
  registration?: string;
  invalidationPending?: boolean;
  id: string;
  alertId: string;
  riverId: string | null;
  riverSlug: string;
  triggeredScore: number;
  triggeredLabel: string;
  threshold: RiverAlertThreshold;
  message: string;
  sentAt: string;
  deliveryMethod?: RiverAlertDeliveryMethod;
  provider?: 'azure' | 'expo' | 'log';
  deliveryId?: string | null;
  deliveryKey?: string;
  deliveryStatus?: 'accepted' | 'delivered' | 'failed' | 'unresolved' | 'simulated';
  deliveryUpdatedAt?: string;
  deliveryError?: string | null;
}

interface AlertsStore {
  alerts: RiverThresholdAlert[];
}

interface AlertEventsStore {
  events: RiverAlertEvent[];
}

function validDate(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isRiverThresholdAlert(value: unknown): value is RiverThresholdAlert {
  if (!isRecord(value)) {
    return false;
  }

  return (
    (value.registration === undefined || isString(value.registration)) &&
    (value.decisionGeneration === undefined || validDate(value.decisionGeneration)) &&
    (value.attempt === undefined || (isRecord(value.attempt) &&
      isString(value.attempt.key) && !!value.attempt.key &&
      validDate(value.attempt.generatedAt) && validDate(value.attempt.reservedAt) &&
      isOneOf(value.attempt.state, ['pending', 'recorded', 'rejected', 'released'] as const))) &&
    isString(value.id) &&
    isString(value.email) &&
    (value.expoPushToken === undefined || isNullableString(value.expoPushToken)) &&
    (value.deliveryMethod === undefined || isOneOf(value.deliveryMethod, ['email', 'push'] as const)) &&
    value.type === 'river_threshold' &&
    isNullableString(value.riverId) &&
    isString(value.riverSlug) &&
    isString(value.riverName) &&
    isString(value.riverReach) &&
    isOneOf(value.threshold, ['good', 'strong'] as const) &&
    isBoolean(value.isActive) &&
    isOneOf(value.lastState, ['below_threshold', 'at_or_above_threshold'] as const) &&
    (value.belowSince === undefined || isNullableString(value.belowSince)) &&
    isNullableString(value.lastTriggeredAt) &&
    isNullableString(value.lastEvaluatedAt) &&
    isString(value.createdAt) &&
    isString(value.updatedAt)
  );
}

function isRiverAlertEvent(value: unknown): value is RiverAlertEvent {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isString(value.id) &&
    (value.registration === undefined || isString(value.registration)) &&
    (value.invalidationPending === undefined || isBoolean(value.invalidationPending)) &&
    isString(value.alertId) &&
    isNullableString(value.riverId) &&
    isString(value.riverSlug) &&
    isNumber(value.triggeredScore) &&
    isString(value.triggeredLabel) &&
    isOneOf(value.threshold, ['good', 'strong'] as const) &&
    isString(value.message) &&
    isString(value.sentAt) &&
    (value.deliveryMethod === undefined || isOneOf(value.deliveryMethod, ['email', 'push'] as const)) &&
    (value.provider === undefined || isOneOf(value.provider, ['azure', 'expo', 'log'] as const)) &&
    (value.deliveryId === undefined || isNullableString(value.deliveryId)) &&
    (value.deliveryKey === undefined || isString(value.deliveryKey)) &&
    (value.deliveryStatus === undefined || isOneOf(value.deliveryStatus, ['accepted', 'delivered', 'failed', 'unresolved', 'simulated'] as const)) &&
    (value.deliveryUpdatedAt === undefined || isString(value.deliveryUpdatedAt)) &&
    (value.deliveryError === undefined || isNullableString(value.deliveryError))
  );
}

export function isAlertsStore(value: unknown): value is AlertsStore {
  return isRecord(value) && isArrayOf(value.alerts, isRiverThresholdAlert);
}

export function isAlertEventsStore(value: unknown): value is AlertEventsStore {
  return isRecord(value) && isArrayOf(value.events, isRiverAlertEvent);
}

export async function listRiverAlerts(args: { activeOnly?: boolean } = {}): Promise<RiverThresholdAlert[]> {
  const roster = await alertsStorage().readJson<AlertsStore>(alertsBlobName());
  if (!roster && process.env.RIVER_ALERTS_REQUIRE_ROSTER === 'true') throw new Error('Missing alerts roster');
  const store = roster ?? { alerts: [] };
  return (args.activeOnly ? store.alerts.filter((alert) => alert.isActive) : store.alerts).sort((left, right) =>
    left.createdAt.localeCompare(right.createdAt)
  );
}

export async function getRiverAlertById(id: string): Promise<RiverThresholdAlert | null> {
  const store = (await alertsStorage().readJson<AlertsStore>(alertsBlobName())) ?? { alerts: [] };
  return store.alerts.find((alert) => alert.id === id) ?? null;
}

export async function createRiverThresholdAlert(args: {
  email?: string;
  expoPushToken?: string;
  deliveryMethod?: RiverAlertDeliveryMethod;
  riverId?: string | null;
  riverSlug: string;
  riverName: string;
  riverReach: string;
  threshold: RiverAlertThreshold;
  initialState: RiverAlertState;
  now?: string;
}): Promise<{ alert: RiverThresholdAlert; duplicate: boolean; reactivated: boolean }> {
  const deliveryMethod = args.deliveryMethod ?? 'email';
  const email = normalizeEmailAddress(args.email ?? '');
  const expoPushToken = normalizeExpoPushToken(args.expoPushToken);
  const now = args.now ?? new Date().toISOString();
  const storage = alertsStorage();
  let outcome!: { alert: RiverThresholdAlert; duplicate: boolean; reactivated: boolean };
  await mutateJson({ storage, blobName: alertsBlobName(), initial: { alerts: [] } as AlertsStore, mutate: (store) => {
  const existing = store.alerts.find(
    (alert) =>
      alert.type === 'river_threshold' &&
      alertDeliveryMethod(alert) === deliveryMethod &&
      alertContactKey(alert) === (deliveryMethod === 'push' ? expoPushToken : email) &&
      alert.riverSlug === args.riverSlug &&
      alert.threshold === args.threshold
  );

  if (existing?.isActive) {
    outcome = {
      alert: existing,
      duplicate: true,
      reactivated: false,
    };
    return store;
  }

  if (existing) {
    if (deliveryMethod === 'push') existing.registration = randomUUID();
    existing.isActive = true;
    existing.lastState = existing.attempt?.state === 'pending' ? 'at_or_above_threshold' : args.initialState;
    existing.belowSince = null;
    existing.updatedAt = now;
    existing.riverId = args.riverId ?? existing.riverId ?? null;
    existing.riverName = args.riverName;
    existing.riverReach = args.riverReach;
    existing.email = email || existing.email;
    existing.expoPushToken = expoPushToken || existing.expoPushToken || null;
    existing.deliveryMethod = deliveryMethod;
    outcome = {
      alert: existing,
      duplicate: false,
      reactivated: true,
    };
    return store;
  }

  const alert: RiverThresholdAlert = {
    id: `alert_${randomUUID()}`,
    email,
    expoPushToken,
    deliveryMethod,
    type: 'river_threshold',
    riverId: args.riverId ?? null,
    riverSlug: args.riverSlug,
    riverName: args.riverName,
    riverReach: args.riverReach,
    threshold: args.threshold,
    isActive: true,
    lastState: args.initialState,
    belowSince: null,
    lastTriggeredAt: null,
    lastEvaluatedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  store.alerts.push(alert);
  outcome = {
    alert,
    duplicate: false,
    reactivated: false,
  };
  return store;
  }});
  return outcome;
}

// Compare fields even when two updates have the same timestamp. Check again on
// each ETag retry so an old evaluator cannot undo a cancellation or a winning claim.
export function sameAlertVersion(current: RiverThresholdAlert, expected: RiverThresholdAlert) {
  return current.id === expected.id && current.isActive === expected.isActive &&
    current.registration === expected.registration &&
    current.updatedAt === expected.updatedAt && current.lastEvaluatedAt === expected.lastEvaluatedAt &&
    current.lastState === expected.lastState && current.belowSince === expected.belowSince &&
    current.lastTriggeredAt === expected.lastTriggeredAt && current.decisionGeneration === expected.decisionGeneration &&
    current.attempt?.key === expected.attempt?.key && current.attempt?.state === expected.attempt?.state &&
    current.riverSlug === expected.riverSlug && current.threshold === expected.threshold &&
    current.deliveryMethod === expected.deliveryMethod && current.email === expected.email &&
    current.expoPushToken === expected.expoPushToken;
}

export async function updateRiverAlert(
  id: string,
  patch: Partial<Pick<RiverThresholdAlert, 'isActive' | 'lastState' | 'belowSince' | 'lastTriggeredAt' |
    'lastEvaluatedAt' | 'updatedAt' | 'attempt' | 'decisionGeneration'>>,
  expected?: RiverThresholdAlert,
): Promise<RiverThresholdAlert | null> {
  const storage = alertsStorage();
  let result: RiverThresholdAlert | null = null;
  await mutateJson({
    storage, blobName: alertsBlobName(), initial: { alerts: [] } as AlertsStore, skipUnchanged: true,
    mutate(store) {
      result = null;
      const alert = store.alerts.find(candidate => candidate.id === id);
      if (!alert || (expected && !sameAlertVersion(alert, expected))) return store;
      if (patch.isActive && !alert.isActive && alertDeliveryMethod(alert) === 'push') alert.registration = randomUUID();
      if (typeof patch.isActive === 'boolean') alert.isActive = patch.isActive;
      if (patch.lastState) alert.lastState = patch.lastState;
      if (patch.belowSince !== undefined) alert.belowSince = patch.belowSince;
      if (patch.lastTriggeredAt !== undefined) alert.lastTriggeredAt = patch.lastTriggeredAt;
      if (patch.lastEvaluatedAt !== undefined) alert.lastEvaluatedAt = patch.lastEvaluatedAt;
      if (patch.updatedAt) alert.updatedAt = patch.updatedAt;
      if (patch.attempt) alert.attempt = patch.attempt;
      if (patch.decisionGeneration) alert.decisionGeneration = patch.decisionGeneration;
      result = alert;
      return store;
    },
  });
  return result;
}

export async function appendRiverAlertEvent(args: {
  registration?: string;
  alertId: string;
  riverId?: string | null;
  riverSlug: string;
  threshold: RiverAlertThreshold;
  triggeredScore: number;
  triggeredLabel: string;
  message: string;
  sentAt?: string;
  deliveryMethod?: RiverAlertDeliveryMethod;
  provider?: 'azure' | 'expo' | 'log';
  deliveryId?: string | null;
  deliveryKey?: string;
  deliveryStatus?: 'accepted' | 'delivered' | 'failed' | 'unresolved' | 'simulated';
}): Promise<RiverAlertEvent> {
  const sentAt = args.sentAt ?? new Date().toISOString();
  const storage = alertsStorage();
  const event: RiverAlertEvent = {
    id: `event_${randomUUID()}`,
    alertId: args.alertId,
    registration: args.registration,
    riverId: args.riverId ?? null,
    riverSlug: args.riverSlug,
    threshold: args.threshold,
    triggeredScore: args.triggeredScore,
    triggeredLabel: args.triggeredLabel,
    message: args.message,
    sentAt,
    deliveryMethod: args.deliveryMethod,
    provider: args.provider,
    deliveryId: args.deliveryId,
    deliveryKey: args.deliveryKey,
    deliveryStatus: args.deliveryStatus,
    deliveryUpdatedAt: args.deliveryStatus ? sentAt : undefined,
    deliveryError: null,
  };
  await mutateJson({ storage, blobName: eventsBlobName(), initial: { events: [] } as AlertEventsStore, skipUnchanged: true, mutate: (store) => {
    if (!store.events.some(row => row.id === event.id)) store.events.push(event);
    return store;
  }});
  return event;
}

export async function listRiverAlertEvents(): Promise<RiverAlertEvent[]> {
  const store = (await alertsStorage().readJson<AlertEventsStore>(eventsBlobName())) ?? { events: [] };
  return [...store.events].sort((left, right) => left.sentAt.localeCompare(right.sentAt));
}

export async function findRiverAlertEventByDeliveryKey(deliveryKey: string): Promise<RiverAlertEvent | null> {
  const store = (await alertsStorage().readJson<AlertEventsStore>(eventsBlobName())) ?? { events: [] };
  return store.events.find((event) => event.deliveryKey === deliveryKey) ?? null;
}

export function riverReceiptStore() {
  const storage = alertsStorage();
  return receiptStore<RiverAlertEvent>(storage, eventsBlobName(), (events, updatedAt) =>
    disableInvalidRegistrations<AlertsStore>(storage, alertsBlobName(), { alerts: [] },
      store => store.alerts.filter(row => alertDeliveryMethod(row) === 'push'),
      events.map(event => ({ id: event.alertId, registration: event.registration })), updatedAt));
}

export async function updateRiverAlertEvent(
  id: string,
  patch: Partial<Pick<RiverAlertEvent, 'deliveryStatus' | 'deliveryUpdatedAt' | 'deliveryError'>>
): Promise<RiverAlertEvent | null> {
  const storage = alertsStorage();
  let result: RiverAlertEvent | null = null;
  await mutateJson({ storage, blobName: eventsBlobName(), initial: { events: [] } as AlertEventsStore, mutate: (store) => {
  const event = store.events.find((candidate) => candidate.id === id);
  if (!event) return store;

  if (patch.deliveryStatus) {
    event.deliveryStatus = patch.deliveryStatus;
  }
  if (patch.deliveryUpdatedAt) {
    event.deliveryUpdatedAt = patch.deliveryUpdatedAt;
  }
  if (patch.deliveryError !== undefined) {
    event.deliveryError = patch.deliveryError;
  }

  result = event;
  return store;
  }});
  return result;
}

function alertsBlobName() {
  return `${alertsPrefix()}/alerts.json`;
}

function eventsBlobName() {
  return `${alertsPrefix()}/events.json`;
}

export function alertsPrefix() {
  return cleanPathSegment(process.env.RIVER_ALERTS_BLOB_PREFIX || 'river-alerts');
}

// One timestamp per alert store, shared by threshold, Today and Weekend jobs.
// An older producer can finish last with a perfectly current summary ETag.
// Keep this separate from the roster so unchanged decisions cost one write
// per new generation, regardless of how many subscriptions are evaluated.
export async function observeAlertPublication(generatedAt: string, now: Date, dry = false) {
  const generation = Date.parse(generatedAt);
  if (!Number.isSafeInteger(generation) || !(generation <= now.getTime() + 5 * 60_000)) return null;
  type Marker = { generation: number };
  const storage = alertsStorage(value => !!value && typeof value === 'object' &&
    'generation' in value && Number.isSafeInteger(value.generation));
  const blobName = `${alertsPrefix()}/publication.json`;
  const read = () => storage.readJson<Marker>(blobName);
  if (dry) {
    const allowed = async () => ((await read())?.generation ?? -Infinity) <= generation;
    return await allowed() ? allowed : null;
  }
  const marker = await mutateJson<Marker>({
    storage, blobName, initial: { generation }, skipUnchanged: true,
    mutate: current => current.generation < generation ? { generation } : current,
  });
  if (marker.generation !== generation) return null;
  return async () => (await read())?.generation === generation;
}

export function alertsStorage(validate: (value: unknown) => boolean = value => isAlertsStore(value) || isAlertEventsStore(value)): JsonStorage {
  return createJsonStorage({
    containerSasUrl: process.env.RIVER_ALERTS_CONTAINER_SAS_URL,
    requireBlobContainer: Boolean(process.env.RIVER_ALERTS_CONTAINER_SAS_URL) || process.env.RIVER_ALERTS_REQUIRE_ROSTER === 'true',
    localDirectory: process.env.RIVER_ALERTS_DIR || DEFAULT_ALERTS_DIR,
    validate,
    label: 'alerts',
  });
}

function normalizeExpoPushToken(value: string | null | undefined) {
  const token = String(value || '').trim();
  return token || null;
}

export function alertDeliveryMethod(alert: RiverThresholdAlert) {
  return alert.deliveryMethod ?? (alert.expoPushToken ? 'push' : 'email');
}

function alertContactKey(alert: RiverThresholdAlert) {
  return alertDeliveryMethod(alert) === 'push' ? alert.expoPushToken ?? '' : alert.email;
}
