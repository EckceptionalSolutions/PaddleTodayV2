import type { RiverAccessPoint, RiverDetailApiResult, RiverGeometryResponse } from '@paddletoday/api-contract';
import { missingOfflineDetails, offlineOutlineNotice, needsLandingCheck, notesOnly, offlineReview, reviewMessage, reviewOfflineTrip, type OfflineReview } from './offline-trip-review';
import { tripTimingError } from './trip-time';
import { parseTripDraftRecord, type TripDraft, type TripDraftTarget } from './trip-drafts';
import { isRecord, parseJson } from './storage';
import { buildOfflineTripSegment, clipOfflineSegmentGeometry, type OfflineTripSegment } from './offline-trip-segment';
import { captureOfflineConditions, validOfflineConditions, type OfflineConditions } from './offline-conditions';

export interface OfflineStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
}
export type OfflineAccess = RiverAccessPoint & { id: string; latitude: number; longitude: number; note?: string };
export interface OfflineTrip {
  review?: OfflineReview;
  version: 1 | 2;
  target: TripDraftTarget;
  savedAt: string;
  referenceGeneratedAt: string | null;
  name: string;
  reach: string;
  putIn: OfflineAccess;
  takeOut: OfflineAccess;
  draft: TripDraft;
  // Historical conditions have their own timestamps and never become live query data.
  conditions?: OfflineConditions;
  facts: Array<{ label: string; text: string }>;
  geometry: { lines: number[][][]; source: string } | null;
  segment?: OfflineTripSegment;
  missing: string[];
}
export type OfflineTripSummary = Pick<OfflineTrip, 'target' | 'savedAt' | 'name' | 'draft' | 'missing' | 'review'> & {
  putIn: { name: string };
  takeOut: { name: string };
  bytes: number;
};

export function offlineTripSummary(packet: OfflineTrip, bytes = offlineTripBytes(packet)): OfflineTripSummary {
  const { target, savedAt, name, draft } = packet;
  const missing = missingOfflineDetails(packet);
  return { target, savedAt, name, draft, missing, review: offlineReview(target, packet), putIn: { name: packet.putIn.name }, takeOut: { name: packet.takeOut.name }, bytes };
}

function validSummary(value: unknown, target: TripDraftTarget): value is OfflineTripSummary {
  if (!isRecord(value) || typeof value.name !== 'string' || !isRecord(value.putIn) || typeof value.putIn.name !== 'string'
    || !isRecord(value.takeOut) || typeof value.takeOut.name !== 'string' || typeof value.bytes !== 'number'
    || !Number.isSafeInteger(value.bytes) || value.bytes <= 0 || value.bytes > 750_000
    || !Array.isArray(value.missing) || !value.missing.every(item => typeof item === 'string')) return false;
  const record = parseTripDraftRecord(JSON.stringify({ ...value, version: 1 }));
  return !!record && offlineTripId(target) === offlineTripId(record.target);
}

const headPrefix = 'paddletoday:offline-trip:v1:';
const dataPrefix = 'paddletoday:offline-trip-data:v1:';
const queues = new WeakMap<OfflineStorage, Map<string, Promise<unknown>>>();
export const offlineTripId = (target: TripDraftTarget) => JSON.stringify([target.routeSlug, target.putInId, target.takeOutId]);
const headKey = (target: TripDraftTarget) => headPrefix + offlineTripId(target);
const revisionPrefix = (target: TripDraftTarget) => dataPrefix + offlineTripId(target) + ':';
function queued<T>(storage: OfflineStorage, target: TripDraftTarget, action: () => Promise<T>): Promise<T> {
  let queue = queues.get(storage);
  if (!queue) { queue = new Map(); queues.set(storage, queue); }
  const key = headKey(target);
  const result = (queue.get(key) ?? Promise.resolve()).catch(() => {}).then(action);
  queue.set(key, result);
  void result.finally(() => { if (queue.get(key) === result) queue.delete(key); }).catch(() => {});
  return result;
}
export function mappedAccess(point: RiverAccessPoint | undefined): point is OfflineAccess {
  return Boolean(point?.id && point.name && typeof point.latitude === 'number' && Number.isFinite(point.latitude)
    && Math.abs(point.latitude) <= 90 && typeof point.longitude === 'number' && Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180);
}
function validLines(value: unknown): value is number[][][] {
  return Array.isArray(value) && value.length > 0 && value.length <= 500 && value.every(line => Array.isArray(line) && line.length >= 2
    && line.every(point => Array.isArray(point) && point.length === 2 && point.every(n => typeof n === 'number' && Number.isFinite(n))
      && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90)) && value.reduce((sum, line) => sum + line.length, 0) <= 12_000;
}
export function packetGeometry(response: RiverGeometryResponse, slug: string): NonNullable<OfflineTrip['geometry']> {
  if (response.routeId !== slug || typeof response.source !== 'string') throw new Error('Unexpected route geometry');
  const geometry = response.geometry;
  const lines = geometry?.type === 'LineString' ? [geometry.coordinates] : geometry?.type === 'MultiLineString' ? geometry.coordinates : null;
  if (!validLines(lines)) throw new Error('Route geometry is missing, invalid or too large');
  return { lines, source: response.source };
}
function parsePacket(raw: string | null): OfflineTrip | null {
  const p = parseJson(raw);
  const validSegment = (value: unknown): value is OfflineTripSegment => {
    if (!isRecord(value) || !Array.isArray(value.missing) || !value.missing.every(m => typeof m === 'string')) return false;
    const duration = value.estimatedPaddleMinutes;
    const validDuration = duration === null || isRecord(duration)
      && typeof duration.min === 'number' && Number.isInteger(duration.min)
      && typeof duration.max === 'number' && Number.isInteger(duration.max)
      && duration.min > 0 && duration.max >= duration.min;
    const distance = value.distanceMiles;
    const validDistance = distance === null || typeof distance === 'number' && Number.isFinite(distance) && distance > 0;
    const segmentGeometry = value.geometry;
    const validGeometry = segmentGeometry === null || isRecord(segmentGeometry) && validLines(segmentGeometry.lines);
    return validDistance && validDuration && validGeometry;
  };
  const draftCompatible = isRecord(p) ? parseTripDraftRecord(JSON.stringify({ version: 1, target: p.target, savedAt: p.savedAt, draft: p.draft })) : null;
  if (!isRecord(p) || (p.version !== 1 && p.version !== 2) || !draftCompatible
    || typeof p.name !== 'string' || typeof p.reach !== 'string'
    || !(p.referenceGeneratedAt === null || typeof p.referenceGeneratedAt === 'string' && Number.isFinite(Date.parse(p.referenceGeneratedAt)))
    || !isRecord(p.putIn) || !mappedAccess(p.putIn as unknown as RiverAccessPoint)
    || !isRecord(p.takeOut) || !mappedAccess(p.takeOut as unknown as RiverAccessPoint)
    || !Array.isArray(p.facts) || !p.facts.every(f => isRecord(f) && typeof f.label === 'string' && typeof f.text === 'string')
    || !Array.isArray(p.missing) || !p.missing.every(m => typeof m === 'string')
    || !(p.geometry === null || isRecord(p.geometry) && typeof p.geometry.source === 'string' && validLines(p.geometry.lines))
    || (p.segment !== undefined && !validSegment(p.segment))
    || (p.conditions !== undefined && !validOfflineConditions(p.conditions))) return null;
  const packet = p as unknown as OfflineTrip;
  delete packet.review;
  if (packet.target.putInId !== packet.putIn.id || packet.target.takeOutId !== packet.takeOut.id
    || packet.putIn.id === packet.takeOut.id || (!packet.geometry && !packet.missing.includes('Route geometry'))) return null;
  // Older downloads could contain a fragment far from one landing. Keep
  // the itinerary and edits, but hide that selected outline on read.
  if (packet.segment?.geometry && !clipOfflineSegmentGeometry(
    packet.segment.geometry.lines, packet.putIn, packet.takeOut, packet.target.routeSlug,
  )) {
    packet.segment.geometry = null;
    if (!packet.segment.missing.includes('Selected segment geometry')) packet.segment.missing.push('Selected segment geometry');
  }
  return packet;
}
async function readHead(storage: OfflineStorage, target: TripDraftTarget) {
  const raw = await storage.getItem(headKey(target));
  if (raw === null) return null;
  const head = parseJson(raw);
  if (!isRecord(head) || typeof head.revision !== 'string' || !head.revision.startsWith(revisionPrefix(target))) throw new Error('Offline trip could not be read. Nothing was removed.');
  return { revision: head.revision, summary: head.summary };
}
async function readRevision(storage: OfflineStorage, target: TripDraftTarget, revision: string) {
  const packet = parsePacket(await storage.getItem(revision));
  if (!packet || offlineTripId(packet.target) !== offlineTripId(target)) throw new Error('Offline trip could not be read. Nothing was removed.');
  return packet;
}
async function read(storage: OfflineStorage, target: TripDraftTarget) {
  const head = await readHead(storage, target);
  return head && readRevision(storage, target, head.revision);
}
export function loadOfflineTrip(storage: OfflineStorage, target: TripDraftTarget) {
  return queued(storage, target, async () => {
    const packet = await read(storage, target);
    return packet && reviewOfflineTrip(packet);
  });
}
export function loadOfflineTripForDisplay(storage: OfflineStorage, target: TripDraftTarget) {
  return queued(storage, target, async () => {
    const head = await readHead(storage, target);
    if (!head) return null;
    const packet = await readRevision(storage, target, head.revision);
    const bytes = validSummary(head.summary, target) ? head.summary.bytes : offlineTripBytes(packet);
    return { packet: reviewOfflineTrip(packet), bytes };
  });
}
export async function listOfflineTrips(storage: OfflineStorage) {
  const allKeys = new Set(await storage.getAllKeys());
  const keys = [...allKeys].filter(key => key.startsWith(headPrefix));
  const records: OfflineTripSummary[] = [];
  let unreadable = 0;
  await Promise.all(keys.map(async key => {
    try {
      const parts = JSON.parse(key.slice(headPrefix.length));
      if (!Array.isArray(parts) || parts.length !== 3) throw new Error('Invalid target');
      const target = { routeSlug: parts[0], putInId: parts[1], takeOutId: parts[2] };
      const summary = await queued(storage, target, async () => {
        const head = await readHead(storage, target);
        if (!head) return null;
        const indexed = allKeys.has(head.revision) && validSummary(head.summary, target) ? head.summary : null;
        if (indexed && !needsLandingCheck(target.routeSlug)) {
          return { ...indexed, review: offlineReview(target) };
        }
        const packet = await readRevision(storage, target, head.revision);
        const summary = offlineTripSummary(packet);
        if (indexed) return summary;
        // Older installs have revision-only pointers. Upgrade them under the same per-trip write lock.
        try { await storage.setItem(key, JSON.stringify({ revision: head.revision, summary })); } catch { /* Retry next time. */ }
        return summary;
      });
      if (summary) records.push(summary);
    } catch { unreadable++; }
  }));
  return { records: records.sort((a, b) => b.savedAt.localeCompare(a.savedAt)), unreadable };
}
export function offlineTripBytes(packet: OfflineTrip) {
  return serializedBytes(JSON.stringify(packet));
}
function serializedBytes(value: string) {
  return new TextEncoder().encode(value).byteLength;
}
export function removeOfflineTrip(storage: OfflineStorage, target: TripDraftTarget) {
  return queued(storage, target, async () => {
    // Remove the visible pointer first; staged revisions can never appear as trips.
    await storage.removeItem(headKey(target));
    const keys = (await storage.getAllKeys()).filter(key => key.startsWith(revisionPrefix(target)));
    await Promise.all(keys.map(key => storage.removeItem(key)));
  });
}
async function commit(storage: OfflineStorage, packet: OfflineTrip, signal: AbortSignal) {
  const target = packet.target;
  const serialized = JSON.stringify(packet);
  const bytes = serializedBytes(serialized);
  if (bytes > 750_000 || !parsePacket(serialized)) throw new Error('Offline trip could not be saved. Previous trip is unchanged.');
  const revision = revisionPrefix(target) + Date.now() + '-' + Math.random().toString(36).slice(2);
  // A crash before the pointer switch leaves the previous trip visible.
  await storage.setItem(revision, serialized);
  if (await storage.getItem(revision) !== serialized) throw new Error('Offline trip could not be verified. Previous trip is unchanged.');
  if (signal.aborted) throw new Error('Download cancelled. Previous offline trip is unchanged.');
  await storage.setItem(headKey(target), JSON.stringify({ revision, summary: offlineTripSummary(packet, bytes) }));
  try {
    const obsolete = (await storage.getAllKeys()).filter(key => key.startsWith(revisionPrefix(target)) && key !== revision);
    await Promise.all(obsolete.map(key => storage.removeItem(key)));
  } catch { /* Unreferenced revisions are ignored and retried on removal/update. */ }
  return reviewOfflineTrip(packet);
}
export function retryOfflineGeometry(storage: OfflineStorage, target: TripDraftTarget,
  fetchGeometry: (slug: string, signal: AbortSignal) => Promise<RiverGeometryResponse>, signal: AbortSignal) {
  return queued(storage, target, async () => {
    const previous = await read(storage, target);
    if (!previous) throw new Error('Offline trip is no longer saved. Prepare it again from the route.');
    const review = offlineReview(target, previous);
    if (review && notesOnly(review)) throw new Error(reviewMessage[review]);
    const notice = offlineOutlineNotice(target.routeSlug);
    if (notice) throw new Error(notice);
    const geometry = packetGeometry(await fetchGeometry(target.routeSlug, signal), target.routeSlug);
    if (signal.aborted) throw new Error('Download cancelled. Previous offline trip is unchanged.');
    const segment = previous.segment
      ? { ...previous.segment, geometry: clipOfflineSegmentGeometry(geometry.lines, previous.putIn, previous.takeOut, target.routeSlug), missing: previous.segment.missing.filter(m => m !== 'Selected segment geometry') }
      : undefined;
    if (segment && !segment.geometry && !segment.missing.includes('Selected segment geometry')) segment.missing.push('Selected segment geometry');
    return commit(storage, { ...previous, geometry, segment, savedAt: new Date().toISOString(), missing: previous.missing.filter(m => m !== 'Route geometry') }, signal);
  });
}
export function updateOfflineTripDraft(storage: OfflineStorage, target: TripDraftTarget, draft: TripDraft, signal: AbortSignal) {
  const snapshot = { ...draft };
  const problem = tripTimingError(snapshot);
  if (problem) return Promise.reject(new Error(problem.message));
  return queued(storage, target, async () => {
    const previous = await read(storage, target);
    if (!previous) throw new Error('Offline trip is no longer saved. Prepare it again from the route.');
    if (signal.aborted) throw new Error('Update cancelled. Previous offline trip is unchanged.');
    return commit(storage, { ...previous, draft: snapshot, savedAt: new Date().toISOString() }, signal);
  });
}
export function downloadOfflineTrip(storage: OfflineStorage, input: {
  detail: RiverDetailApiResult; putIn: RiverAccessPoint | undefined; takeOut: RiverAccessPoint | undefined; draft: TripDraft;
}, fetchGeometry: (slug: string, signal: AbortSignal) => Promise<RiverGeometryResponse>, signal: AbortSignal) {
  // Snapshot the selected segment and personal edits at the explicit download action.
  const { detail, putIn, takeOut } = input;
  const problem = tripTimingError(input.draft);
  if (problem) return Promise.reject(new Error(problem.message));
  if (!mappedAccess(putIn) || !mappedAccess(takeOut) || putIn.id === takeOut.id) return Promise.reject(new Error('Choose two different mapped access points first.'));
  const river = detail.river;
  const target: TripDraftTarget = { routeSlug: river.slug, putInId: putIn.id, takeOutId: takeOut.id,
    routeName: river.name, putInName: putIn.name, takeOutName: takeOut.name };
  const review = offlineReview(target, { putIn, takeOut, facts: [{ label: 'Full route distance', text: river.distanceLabel }] });
  if (review && notesOnly(review)) return Promise.reject(new Error(reviewMessage[review]));
  const logistics = river.logistics;
  const facts = [
    { label: 'Full route distance', text: river.distanceLabel }, { label: 'Full route paddle time', text: river.estimatedPaddleTime },
    { label: 'Shuttle', text: logistics?.shuttle ?? '' }, { label: 'Permits', text: logistics?.permits ?? '' },
    { label: 'Camping', text: logistics?.camping ?? '' }, { label: 'Route logistics', text: logistics?.summary ?? '' },
    { label: 'Access caveats', text: logistics?.accessCaveats?.join('\n') ?? '' },
    { label: 'Watch for', text: logistics?.watchFor?.join('\n') ?? '' },
    { label: 'Safety notes', text: river.safetyProfile?.safetyNotes.join('\n') ?? '' },
  ].filter(f => f.text);
  const access = (point: OfflineAccess): OfflineAccess => ({ id: point.id, name: point.name, latitude: point.latitude, longitude: point.longitude,
    note: river.accessPoints?.find(p => p.id === point.id)?.note });
  const packet: OfflineTrip = { version: 2, target, savedAt: new Date().toISOString(),
    referenceGeneratedAt: Number.isFinite(Date.parse(detail.generatedAt)) ? detail.generatedAt : null,
    name: river.name, reach: river.reach, putIn: access(putIn), takeOut: access(takeOut), draft: { ...input.draft }, facts,
    geometry: null, segment: undefined, missing: logistics?.shuttle ? [] : ['Shuttle logistics'] };
  packet.conditions = captureOfflineConditions(detail, packet.savedAt);
  return queued(storage, target, async () => {
    if (signal.aborted) throw new Error('Download cancelled. Previous offline trip is unchanged.');
    const previous = await read(storage, target); // Failed reads must never authorize replacing a saved trip.
    let geometryResponse: RiverGeometryResponse | null = null;
    if (!offlineOutlineNotice(river.slug)) {
      try {
        geometryResponse = await fetchGeometry(river.slug, signal);
        packet.geometry = packetGeometry(geometryResponse, river.slug);
      } catch { geometryResponse = null; }
    }
    if (!packet.geometry) packet.missing.push('Route geometry');
    packet.segment = buildOfflineTripSegment({ detail, putIn, takeOut, geometryResponse });
    if (signal.aborted) throw new Error('Download cancelled. Previous offline trip is unchanged.');
    if (previous && missingOfflineDetails(previous).length === 0 && missingOfflineDetails(packet).length > 0) throw new Error('Update incomplete. Your previous complete offline trip is still saved. Retry with a connection.');
    return commit(storage, packet, signal);
  });
}
