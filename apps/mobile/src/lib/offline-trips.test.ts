import { describe, expect, it, vi } from 'vitest';
import type { RiverDetailApiResult, RiverGeometryResponse } from '@paddletoday/api-contract';
import { downloadOfflineTrip, listOfflineTrips, loadOfflineTrip, loadOfflineTripForDisplay, removeOfflineTrip, retryOfflineGeometry, updateOfflineTripDraft } from './offline-trips';
import { buildOfflineTripSegment, selectedSegmentDistance } from './offline-trip-segment';
import { compareOfflineTripDraft } from './offline-trip-freshness';
import type { TripDraft } from './trip-drafts';

function memory() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: vi.fn(async (key: string) => values.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => { values.set(key, value); }),
    removeItem: vi.fn(async (key: string) => { values.delete(key); }),
    getAllKeys: vi.fn(async () => [...values.keys()]),
  };
}

const draft: TripDraft = { launch: '2030-06-15 09:00', expected: '2030-06-15 12:00', checkIn: '', groupSize: '3', boat: 'Canoe', vehicle: 'Shuttle', note: 'Meet at the landing' };
const detail = {
  generatedAt: '2026-09-12T10:00:00.000Z',
  river: {
    slug: 'river-a', name: 'River A', reach: 'North to South', distanceLabel: '12 miles', estimatedPaddleTime: '4 hours',
    putIn: { id: 'put-in', name: 'North Landing', latitude: 45.1, longitude: -93.1 },
    takeOut: { id: 'take-out', name: 'South Landing', latitude: 45.0, longitude: -93.0 },
    accessPoints: [
      { id: 'put-in', name: 'North Landing', latitude: 45.1, longitude: -93.1, mileFromStart: 0, segmentKind: 'creek', note: 'Park by the sign' },
      { id: 'take-out', name: 'South Landing', latitude: 45.0, longitude: -93.0, mileFromStart: 12, segmentKind: 'creek' },
    ],
    logistics: { distanceLabel: '12 miles', estimatedPaddleTime: '4 hours', shuttle: 'Leave one vehicle at South Landing', permits: 'None', camping: 'None', summary: 'Simple shuttle', accessCaveats: ['Seasonal parking'], watchFor: ['Strainers'] },
    safetyProfile: { safetyNotes: ['Wear a PFD'] },
  },
} as unknown as RiverDetailApiResult;
const geometry: RiverGeometryResponse = { requestId: 'req', routeId: 'river-a', state: 'MN', source: 'canonical', geometry: { type: 'LineString', coordinates: [[-93.1, 45.1], [-93.05, 45.05], [-93.0, 45.0]] } };
const signal = () => new AbortController().signal;

describe('offline trip packets', () => {
  it('derives selected distance, duration, and clipped geometry from access points', () => {
    expect(selectedSegmentDistance(detail.river.accessPoints, detail.river.accessPoints![0], detail.river.accessPoints![1], detail.river.distanceLabel)).toBe(12);
    const segment = buildOfflineTripSegment({ detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], geometryResponse: geometry });
    expect(segment).toMatchObject({ distanceMiles: 12, estimatedPaddleMinutes: { min: 240, max: 240 }, geometry: { lines: [geometry.geometry.coordinates] }, missing: [] });
  });

  it('does not invent a segment for disconnected geometry or missing access mileage', () => {
    const disconnected = { ...geometry, geometry: { type: 'MultiLineString' as const, coordinates: [[[-93.1, 45.1], [-93.05, 45.05]], [[-93.0, 45.0], [-92.98, 44.98]]] } };
    const segment = buildOfflineTripSegment({ detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], geometryResponse: disconnected });
    expect(segment.geometry).toBeNull();
    const withoutMileage = { ...detail, river: { ...detail.river, accessPoints: detail.river.accessPoints!.map(point => ({ ...point, mileFromStart: Number.NaN })) } } as unknown as RiverDetailApiResult;
    expect(selectedSegmentDistance(withoutMileage.river.accessPoints, withoutMileage.river.accessPoints![0], withoutMileage.river.accessPoints![1], withoutMileage.river.distanceLabel)).toBeNull();
  });

  it('keeps saved notes but hides a partial selected line on download, retry and legacy reads', async () => {
    const storage = memory();
    const input = { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft };
    const lines = [[[-93.1, 45.1], [-93.005, 45.005]]];
    const partial: RiverGeometryResponse = { ...geometry, geometry: { type: 'MultiLineString', coordinates: lines } };
    const packet = await downloadOfflineTrip(storage, input, async () => partial, signal());
    expect(packet.segment?.geometry).toBeNull();
    const head = [...storage.values.keys()].find(key => key.startsWith('paddletoday:offline-trip:v1:'))!;
    const { revision } = JSON.parse(storage.values.get(head)!);
    const legacy = JSON.parse(storage.values.get(revision)!);
    legacy.segment.geometry = { lines };
    legacy.segment.missing = [];
    storage.values.set(revision, JSON.stringify(legacy));
    const restored = await loadOfflineTripForDisplay(storage, packet.target);
    expect(restored?.packet.segment).toMatchObject({ geometry: null, missing: ['Selected segment geometry'] });
    expect(restored?.packet.draft.note).toBe(draft.note);
    expect((await retryOfflineGeometry(storage, packet.target, async () => partial, signal())).segment?.geometry).toBeNull();
    expect((await retryOfflineGeometry(storage, packet.target, async () => geometry, signal())).segment?.geometry).toBeTruthy();
  });

  it('opens the current revision with its exact UTF-8 size, including legacy heads', async () => {
    const storage = memory();
    const input = { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft };
    const first = await downloadOfflineTrip(storage, input, async () => geometry, signal());
    const latest = await updateOfflineTripDraft(storage, first.target, { ...draft, note: 'Caf\u00e9, \u6cb3, \u{1f6f6}' }, signal());
    const expected = { packet: latest, bytes: new TextEncoder().encode(JSON.stringify(latest)).length };
    expect(await loadOfflineTripForDisplay(storage, first.target)).toEqual(expected);
    const headKey = [...storage.values.keys()].find(key => key.startsWith('paddletoday:offline-trip:v1:'))!;
    const { revision } = JSON.parse(storage.values.get(headKey)!);
    storage.values.set(headKey, JSON.stringify({ revision }));
    expect(await loadOfflineTripForDisplay(storage, first.target)).toEqual(expected);
    storage.values.delete(revision);
    await expect(loadOfflineTripForDisplay(storage, first.target)).rejects.toThrow();
  });

  it('commits a complete reference packet and reopens it from storage', async () => {
    const storage = memory();
    const packet = await downloadOfflineTrip(storage, { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft }, async () => geometry, signal());
    expect(packet.missing).toEqual([]);
    expect(packet.geometry?.lines[0]).toHaveLength(3);
    expect(packet.draft.note).toBe('Meet at the landing');
    expect(packet.conditions?.generatedAt).toBe(detail.generatedAt);
    expect(packet.conditions?.downloadedAt).toBe(packet.savedAt);
    const reopened = await loadOfflineTrip(storage, packet.target);
    expect(reopened).toMatchObject({ putIn: { id: 'put-in' }, takeOut: { id: 'take-out' }, geometry: packet.geometry });
    expect((await listOfflineTrips(storage)).records).toHaveLength(1);
  });

  it('lists lightweight cards, upgrades revision-only pointers, and reads geometry on open', async () => {
    const storage = memory();
    const packet = await downloadOfflineTrip(storage, { detail, putIn: detail.river.putIn, takeOut: detail.river.takeOut, draft }, async () => geometry, signal());
    const [key, raw] = [...storage.values.entries()].find(([key]) => key.startsWith('paddletoday:offline-trip:v1:'))!;
    const { revision } = JSON.parse(raw);
    storage.values.set(key, JSON.stringify({ revision }));
    const first = await listOfflineTrips(storage);
    expect(first.records[0]).toMatchObject({ target: packet.target, draft, missing: [], bytes: new TextEncoder().encode(JSON.stringify(packet)).length });
    expect(first.records[0]).not.toHaveProperty('geometry');
    storage.getItem.mockClear();
    expect(await listOfflineTrips(storage)).toEqual(first);
    expect(storage.getItem).toHaveBeenCalledExactlyOnceWith(key);
    expect((await loadOfflineTrip(storage, packet.target))?.geometry).toEqual(packet.geometry);
    storage.values.delete(revision);
    expect(await listOfflineTrips(storage)).toEqual({ records: [], unreadable: 1 });
  });

  it('keeps a prior complete packet when an update cannot download geometry', async () => {
    const storage = memory();
    const first = await downloadOfflineTrip(storage, { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft }, async () => geometry, signal());
    await expect(downloadOfflineTrip(storage, { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft: { ...draft, note: 'New note' } }, async () => { throw new Error('offline'); }, signal())).rejects.toThrow('previous complete offline trip');
    expect((await loadOfflineTrip(storage, first.target))?.draft.note).toBe('Meet at the landing');
  });

  it('preserves dated conditions through storage, draft updates and geometry retries', async () => {
    const storage = memory();
    const withConditions = { ...detail, score: 88, rating: 'Good', readiness: { status: 'ready' }, confidence: { label: 'High' },
      gauge: { current: 6.31, unit: 'ft', observedAt: '2026-09-12T09:00:00Z', gaugeSource: 'USGS', trend: 'steady' } } as unknown as RiverDetailApiResult;
    const packet = await downloadOfflineTrip(storage, { detail: withConditions, putIn: detail.river.putIn, takeOut: detail.river.takeOut, draft }, async () => geometry, signal());
    expect((await loadOfflineTrip(storage, packet.target))?.conditions).toEqual(packet.conditions);
    await updateOfflineTripDraft(storage, packet.target, { ...draft, note: 'Changed later' }, signal());
    const retried = await retryOfflineGeometry(storage, packet.target, async () => geometry, signal());
    expect(retried.conditions).toEqual(packet.conditions);
    expect(retried.conditions?.facts.find(fact => fact.label === 'Gauge reading')).toMatchObject({ text: '6.31 ft', observedAt: '2026-09-12T09:00:00Z' });
  });

  it('opens older version-1 and version-2 packets without conditions', async () => {
    for (const version of [1, 2]) {
      const storage = memory();
      const packet = await downloadOfflineTrip(storage, { detail, putIn: detail.river.putIn, takeOut: detail.river.takeOut, draft }, async () => geometry, signal());
      const entry = [...storage.values.entries()].find(([key]) => key.startsWith('paddletoday:offline-trip-data:'))!;
      const legacy = JSON.parse(entry[1]);
      legacy.version = version;
      delete legacy.conditions;
      storage.values.set(entry[0], JSON.stringify(legacy));
      const loaded = await loadOfflineTrip(storage, packet.target);
      expect(loaded?.version).toBe(version);
      expect(loaded?.conditions).toBeUndefined();
      expect(loaded?.geometry).toEqual(packet.geometry);
    }
  });

  it('keeps the previous packet when the visible pointer cannot be committed', async () => {
    const storage = memory();
    const first = await downloadOfflineTrip(storage, { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft }, async () => geometry, signal());
    const originalSetItem = storage.setItem;
    let failPointer = false;
    storage.setItem = vi.fn(async (key: string, value: string) => {
      if (failPointer && key.startsWith('paddletoday:offline-trip:v1:')) throw new Error('storage unavailable');
      return originalSetItem(key, value);
    });
    failPointer = true;
    await expect(downloadOfflineTrip(storage, { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft: { ...draft, note: 'Edited after first download' } }, async () => geometry, signal())).rejects.toThrow('storage unavailable');
    expect((await loadOfflineTrip(storage, first.target))?.draft.note).toBe('Meet at the landing');
    expect((await listOfflineTrips(storage)).records).toHaveLength(1);
  });

  it('marks missing geometry and retries it without losing the packet', async () => {
    const storage = memory();
    const partial = await downloadOfflineTrip(storage, { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft }, async () => { throw new Error('offline'); }, signal());
    expect(partial.missing).toContain('Route geometry');
    const retried = await retryOfflineGeometry(storage, partial.target, async () => geometry, signal());
    expect(retried.missing).not.toContain('Route geometry');
    expect((await loadOfflineTrip(storage, partial.target))?.geometry?.source).toBe('canonical');
  });

  it('flags saved draft differences and updates only the local draft snapshot', async () => {
    const storage = memory();
    const packet = await downloadOfflineTrip(storage, { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft }, async () => geometry, signal());
    const changed = { ...draft, launch: '2030-06-15 10:00', note: 'Meet at the south lot' };
    expect(compareOfflineTripDraft(packet, { target: packet.target, draft: changed, savedAt: new Date().toISOString() })).toMatchObject({ state: 'differs', changedFields: ['launch', 'note'] });
    const updated = await updateOfflineTripDraft(storage, packet.target, changed, signal());
    expect(updated.draft).toEqual(changed);
    expect(updated.geometry).toEqual(packet.geometry);
    expect(updated.facts).toEqual(packet.facts);
    expect(updated.conditions).toEqual(packet.conditions);
    expect(compareOfflineTripDraft(updated, { target: packet.target, draft: changed, savedAt: new Date().toISOString() }).state).toBe('matches');
  });

  it('removes only the packet and leaves the normal trip draft store untouched', async () => {
    const storage = memory();
    const packet = await downloadOfflineTrip(storage, { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft }, async () => geometry, signal());
    const draftKey = 'paddletoday:trip-draft:v1:["river-a","put-in","take-out"]';
    await storage.setItem(draftKey, JSON.stringify({ version: 1, target: packet.target, draft, savedAt: new Date().toISOString() }));
    await removeOfflineTrip(storage, packet.target);
    expect(await loadOfflineTrip(storage, packet.target)).toBeNull();
    expect(await storage.getItem(draftKey)).toBeTruthy();
  });
});
