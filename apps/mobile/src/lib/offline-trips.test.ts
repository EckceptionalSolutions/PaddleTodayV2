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
  it('rejects backwards times on download and update without replacing the last good copy', async () => {
    const storage = memory();
    const input = { detail, putIn: detail.river.accessPoints![0], takeOut: detail.river.accessPoints![1], draft };
    const packet = await downloadOfflineTrip(storage, input, async () => geometry, signal());
    const backwards = { ...draft, launch: '2030-06-16 09:00' };
    await expect(downloadOfflineTrip(storage, { ...input, draft: backwards }, async () => geometry, signal())).rejects.toThrow(/after launch/);
    await expect(updateOfflineTripDraft(storage, packet.target, { ...draft, checkIn: draft.expected }, signal())).rejects.toThrow(/after the expected/);
    expect((await loadOfflineTrip(storage, packet.target))?.draft).toEqual(draft);
  });

  it('uses published distance and duration for the whole pair without a measured chain', () => {
    const legacy = { ...detail, river: { ...detail.river, accessPoints: undefined } };
    const segment = buildOfflineTripSegment({ detail: legacy, putIn: legacy.river.putIn!, takeOut: legacy.river.takeOut! });
    expect(segment).toMatchObject({ distanceMiles: 12, estimatedPaddleMinutes: { min: 240, max: 240 } });
  });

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
    const withConditions = { ...detail, river: { ...detail.river, conditionZoneId: 'original-zone' }, score: 88, rating: 'Good', readiness: { status: 'ready' }, confidence: { label: 'High' },
      gauge: { current: 6.31, unit: 'ft', observedAt: '2026-09-12T09:00:00Z', gaugeSource: 'USGS', trend: 'steady' } } as unknown as RiverDetailApiResult;
    const packet = await downloadOfflineTrip(storage, { detail: withConditions, putIn: detail.river.putIn, takeOut: detail.river.takeOut, draft }, async () => geometry, signal());
    expect((await loadOfflineTrip(storage, packet.target))?.conditions).toEqual(packet.conditions);
    await updateOfflineTripDraft(storage, packet.target, { ...draft, note: 'Changed later' }, signal());
    const retried = await retryOfflineGeometry(storage, packet.target, async () => geometry, signal());
    expect(retried.conditions).toEqual(packet.conditions);
    expect(retried.conditions?.conditionZoneId).toBe('original-zone');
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

// Build old storage directly so current download validation cannot repair the fixture.
function legacy(slug: string, version: 1 | 2 = 2, from = 'put-in', to = 'take-out') {
  const storage = memory();
  const target = { routeSlug: slug, putInId: from, takeOutId: to };
  const key = JSON.stringify([slug, from, to]);
  const head = 'paddletoday:offline-trip:v1:' + key;
  const revision = 'paddletoday:offline-trip-data:v1:' + key + ':original';
  const packet = {
    version, target, draft, name: 'Old trip', savedAt: detail.generatedAt, referenceGeneratedAt: detail.generatedAt,
    reach: 'Old reach', putIn: { ...detail.river.putIn, id: from }, takeOut: { ...detail.river.takeOut, id: to },
    geometry: { lines: [geometry.geometry.coordinates], source: 'old' }, missing: [],
    segment: { distanceMiles: 12, estimatedPaddleMinutes: { min: 120, max: 120 }, geometry: null, missing: [] },
    facts: [{ label: 'Full route distance', text: '12 miles' }, { label: 'Full route paddle time', text: '2+ hours' },
      { label: 'Route logistics', text: 'A 12-mile trip' }, { label: 'Safety notes', text: 'Hazard note' }],
  };
  const summary = { target, draft, savedAt: packet.savedAt, name: packet.name, missing: [], bytes: 500,
    putIn: { name: packet.putIn.name }, takeOut: { name: packet.takeOut.name } };
  storage.values.set(head, JSON.stringify({ revision, summary }));
  storage.values.set(revision, JSON.stringify(packet));
  return { storage, target, revision, packet, head };
}

const outlineCases = [
  { slug: 'penobscot-river-lincoln-howland', miles: 9.6, label: '9.6 river-mile span including a mandatory portage',
    start: { name: 'South Lincoln Boat Launch', latitude: 45.34172, longitude: -68.56991 },
    end: { name: 'Howland Boat Launch at Tannery Park', latitude: 45.236493, longitude: -68.653777 },
    oldMiles: 11.6, oldStart: 'Lincoln Boat Launch', oldEnd: undefined },
  { slug: 'cahaba-river-old-overton-highway-280', miles: 6.5, label: 'About 6.5 river miles',
    start: { name: 'Old Overton Road canoe launch', latitude: 33.485112, longitude: -86.701893 },
    end: { name: 'US Highway 280 Blueway access reference above the dam', latitude: 33.43202, longitude: -86.713973 },
    oldMiles: 6.4, oldStart: undefined, oldEnd: { latitude: 33.4295935, longitude: -86.7218067 } },
];

describe.each(outlineCases)('withdrawn offline outline for $slug', ({ slug, miles, label, start, end, oldMiles, oldStart, oldEnd }) => {
  const putIn = { ...detail.river.accessPoints![0], ...start, id: slug + '-put-in' };
  const takeOut = { ...detail.river.accessPoints![1], ...end, id: slug + '-take-out', mileFromStart: miles };
  const river = { ...detail.river, slug, putIn, takeOut, accessPoints: [putIn, takeOut], distanceLabel: label,
    logistics: { ...detail.river.logistics!, distanceLabel: label } };
  const input = { putIn, takeOut, draft, detail: { ...detail, river } };
  const line = { lines: [[[start.longitude, start.latitude], [end.longitude, end.latitude]]], source: 'old' };
  it.each([1, 2] as const)('rechecks the index and hides old landings, even after editing v%i notes', async version => {
    const { storage, revision, target, packet } = legacy(slug, version, putIn.id, takeOut.id);
    storage.values.set(revision, JSON.stringify({ ...packet, putIn: { ...putIn, name: oldStart ?? start.name },
      takeOut: { ...takeOut, ...oldEnd }, geometry: line, facts: [{ label: 'Full route distance', text: label }],
      segment: { ...packet.segment, geometry: line, distanceMiles: miles } }));
    expect((await listOfflineTrips(storage)).records[0].review).toBe('landing');
    const copy = await loadOfflineTripForDisplay(storage, target);
    expect(copy?.packet).toMatchObject({ review: 'landing', geometry: null, facts: [], draft });
    expect(copy?.packet.segment).toBeUndefined();
    const edited = await updateOfflineTripDraft(storage, target, { ...draft, note: 'Keep this' }, signal());
    expect(edited).toMatchObject({ review: 'landing', draft: { note: 'Keep this' }, geometry: null });
    expect((await loadOfflineTrip(storage, target))?.review).toBe('landing');
  });
  it('removes both lines even with corrected endpoints and rejects old mileage', async () => {
    const { storage, revision, target, packet } = legacy(slug, 2, putIn.id, takeOut.id);
    const current = { ...packet, putIn, takeOut, geometry: line, facts: [{ label: 'Full route distance', text: label }],
      segment: { ...packet.segment, geometry: line, distanceMiles: miles } };
    storage.values.set(revision, JSON.stringify(current));
    const saved = await loadOfflineTrip(storage, target);
    expect(saved?.review).toBeUndefined();
    expect(saved?.geometry).toBeNull();
    expect(saved?.segment?.geometry).toBeNull();
    storage.values.set(revision, JSON.stringify({ ...current, facts: [{ label: 'Full route distance', text: oldMiles + ' miles' }] }));
    expect((await loadOfflineTrip(storage, target))?.review).toBe('landing');
  });
  it('refreshes an older complete copy without requesting or retrying a held line, and still protects logistics', async () => {
    const { storage, target } = legacy(slug, 2, putIn.id, takeOut.id);
    const fetch = vi.fn(async () => ({ ...geometry, routeId: slug }));
    const refreshed = await downloadOfflineTrip(storage, input, fetch, signal());
    expect(refreshed).toMatchObject({ missing: [], geometry: null, draft });
    expect(refreshed.review).toBeUndefined();
    expect(refreshed.segment?.missing).not.toContain('Selected segment geometry');
    expect((await listOfflineTrips(storage)).records[0].missing).toEqual([]);
    await expect(retryOfflineGeometry(storage, target, fetch, signal())).rejects.toThrow(/outline/i);
    const incomplete = { ...river, logistics: { ...river.logistics, shuttle: '' } };
    await expect(downloadOfflineTrip(storage, { ...input, detail: { ...detail, river: incomplete } }, fetch, signal())).rejects.toThrow(/incomplete/i);
    expect(await loadOfflineTrip(storage, target)).toEqual(refreshed);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('offline upgrade', () => {
  it.each([
    ['bois-brule-river-stones-winneboujou', 'takeOut'],
    ['bois-brule-river-winneboujou-bois-brule', 'putIn'],
  ] as const)('keeps notes but hides old Station Rapids coordinates on %s', async (slug, side) => {
    const { storage, target, revision, packet } = legacy(slug);
    Object.assign(packet[side], { name: 'Winneboujou Landing', latitude: 46.5133, longitude: -91.6022 });
    storage.values.set(revision, JSON.stringify(packet));
    expect((await listOfflineTrips(storage)).records[0].review).toBe('landing');
    const old = await loadOfflineTripForDisplay(storage, target);
    expect(old?.packet).toMatchObject({ review: 'landing', draft, geometry: null, facts: [] });
    expect(old?.packet.segment).toBeUndefined();
    Object.assign(packet[side], { latitude: 46.51654, longitude: -91.60344 });
    storage.values.set(revision, JSON.stringify(packet));
    expect((await loadOfflineTrip(storage, target))?.review).toBeUndefined();
  });

  it.each([
    ['saco-river-fryeburg-dayton', 'withdrawn'],
    ['west-fork-bruneau-rowland-indian-hot-springs', 'withdrawn'],
    ['penobscot-river-winn-lincoln', 'landing'],
    ['penobscot-river-eddington-orrington', 'landing'],
    ['potomac-river-edwards-violettes', 'pair'],
  ])('protects older copies of %s across list, open, draft edit and retry', async (slug, review) => {
    const { storage, target, revision, head } = legacy(slug);
    const original = storage.values.get(revision);
    expect((await listOfflineTrips(storage)).records[0]).toMatchObject({ review, draft });
    const opened = await loadOfflineTripForDisplay(storage, target);
    expect(opened?.packet).toMatchObject({ review, draft, geometry: null, facts: [] });
    expect(opened?.packet.segment).toBeUndefined();
    expect(storage.values.get(revision)).toBe(original);
    const fetch = vi.fn(async () => ({ ...geometry, routeId: slug }));
    await expect(retryOfflineGeometry(storage, target, fetch, signal())).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    const edited = { ...draft, note: 'New note' };
    expect(await updateOfflineTripDraft(storage, target, edited, signal())).toMatchObject({ review, draft: edited });
    expect(await loadOfflineTrip(storage, target)).toMatchObject({ review, draft: edited });
    const saved = JSON.parse(storage.values.get(JSON.parse(storage.values.get(head)!).revision)!);
    expect(saved.geometry.source).toBe('old');
    expect(saved).not.toHaveProperty('review');
  });

  it.each([
    ['penobscot-river-winn-lincoln', 'Winn Boat Launch', 'Lincoln Boat Launch', 45.46761, -68.39326, 45.34172, -68.56991, 'Winn Boat Launch', 'South Lincoln Boat Launch', 13],
    ['penobscot-river-eddington-orrington', 'Eddington north public access', 'Orrington public access', 44.84330, -68.696, 44.69094, -68.81878, 'Eddington Boat Launch', 'South Orrington Boat Launch', 15.8],
  ] as const)('recognizes the historical 11-mile %s copy even though the pins and IDs stayed the same',
    async (slug, from, to, lat1, lon1, lat2, lon2, start, end, miles) => {
      const { storage, target, packet, revision } = legacy(slug, 2, slug + '-put-in', slug + '-take-out');
      Object.assign(packet.putIn, { name: from, latitude: lat1, longitude: lon1 });
      Object.assign(packet.takeOut, { name: to, latitude: lat2, longitude: lon2 });
      packet.segment.distanceMiles = 11;
      packet.facts[0].text = 'About 11 river miles';
      packet.facts[1].text = 'About 4–7 hours';
      storage.values.set(revision, JSON.stringify(packet));
      expect((await listOfflineTrips(storage)).records[0].review).toBe('landing');
      expect((await loadOfflineTrip(storage, target))?.segment).toBeUndefined();
      packet.putIn.name = start;
      packet.takeOut.name = end;
      storage.values.set(revision, JSON.stringify(packet));
      expect((await loadOfflineTrip(storage, target))?.review).toBe('landing');
      packet.facts[0].text = 'About ' + miles + ' river miles';
      packet.facts[1].text = 'Time unknown';
      packet.segment.distanceMiles = miles;
      storage.values.set(revision, JSON.stringify(packet));
      const current = await loadOfflineTrip(storage, target);
      expect(current?.review).toBeUndefined();
      expect(current?.segment).toMatchObject({ distanceMiles: miles, estimatedPaddleMinutes: null });
    });

  it('blocks a stale detail from replacing a withdrawn download', async () => {
    const { storage, target, revision } = legacy('saco-river-fryeburg-dayton', 1);
    const fetch = vi.fn(async () => ({ ...geometry, routeId: target.routeSlug }));
    const stale = { ...detail, river: { ...detail.river, slug: target.routeSlug } };
    await expect(downloadOfflineTrip(storage, { detail: stale, draft, putIn: stale.river.putIn,
      takeOut: stale.river.takeOut }, fetch, signal())).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    expect(storage.values.has(revision)).toBe(true);
  });

  it('keeps access and hazard information for mileage holds without leaking old estimates', async () => {
    const { storage, target } = legacy('russian-river-cloverdale-del-rio', 1);
    expect(await loadOfflineTrip(storage, target)).toMatchObject({ review: 'distance', draft,
      facts: [{ label: 'Safety notes', text: 'Hazard note' }], segment: { distanceMiles: null, estimatedPaddleMinutes: null } });
    expect((await listOfflineTrips(storage)).records[0]).toMatchObject({ review: 'distance' });
  });

  it('repairs legacy rounding only when the stored mileage can support it', async () => {
    const { storage, target, revision, packet } = legacy('river-a');
    packet.segment.distanceMiles = 1;
    packet.segment.estimatedPaddleMinutes = { min: 30, max: 30 };
    packet.facts[1].text = '2 to 2.5 hours';
    storage.values.set(revision, JSON.stringify(packet));
    expect((await loadOfflineTrip(storage, target))?.segment?.estimatedPaddleMinutes).toEqual({ min: 10, max: 13 });
    packet.facts[0].text = '12 to 15 miles';
    storage.values.set(revision, JSON.stringify(packet));
    expect((await loadOfflineTrip(storage, target))?.segment?.estimatedPaddleMinutes).toBeNull();
  });

  it('keeps full-route context but removes selected estimates for an unverified section', async () => {
    const { storage, target } = legacy('millers-river-cass-meadow-arch-street');
    expect(await loadOfflineTrip(storage, target)).toMatchObject({ review: 'section', geometry: { source: 'old' },
      segment: { distanceMiles: null, estimatedPaddleMinutes: null, geometry: null } });
  });

  it('drops obsolete upper bounds and preserves the original open-ended label', async () => {
    const { storage, target } = legacy('river-a');
    const packet = await loadOfflineTrip(storage, target);
    expect(packet?.segment).toMatchObject({ distanceMiles: 12, estimatedPaddleMinutes: null });
    expect(packet?.facts[1].text).toBe('2+ hours');
  });
});
