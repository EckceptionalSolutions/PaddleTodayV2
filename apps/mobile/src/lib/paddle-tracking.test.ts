import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ values: new Map<string, string>(), defineTask: vi.fn(), permission: vi.fn(), request: vi.fn(), registered: vi.fn(), start: vi.fn(), stop: vi.fn() }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: async (key: string) => mocks.values.get(key) ?? null,
  setItem: async (key: string, value: string) => { mocks.values.set(key, value); },
  removeItem: async (key: string) => { mocks.values.delete(key); },
} }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'test-recording' }));
vi.mock('expo-task-manager', () => ({ defineTask: mocks.defineTask, isAvailableAsync: async () => true }));
vi.mock('expo-location', () => ({
  Accuracy: { High: 4 }, ActivityType: { Fitness: 3 },
  getForegroundPermissionsAsync: mocks.permission, requestForegroundPermissionsAsync: mocks.request,
  hasServicesEnabledAsync: async () => true, hasStartedLocationUpdatesAsync: mocks.registered,
  startLocationUpdatesAsync: mocks.start, stopLocationUpdatesAsync: mocks.stop,
  getCurrentPositionAsync: async () => ({ coords: { latitude: 45, longitude: -93, accuracy: 10 }, timestamp: Date.now() }),
}));

const route = { slug: '', name: 'QA river', putInId: '', putInName: '', takeOutId: '', takeOutName: '' };
const granted = { granted: true, android: { accuracy: 'fine' } };
beforeEach(() => {
  vi.resetModules(); vi.clearAllMocks(); mocks.values.clear();
  mocks.permission.mockResolvedValue(granted); mocks.request.mockResolvedValue(granted);
  mocks.registered.mockResolvedValue(true); mocks.start.mockResolvedValue(undefined); mocks.stop.mockResolvedValue(undefined);
});

describe('recording recovery', () => {
  it('pauses a saved recording after a process restart even if Android retains task registration', async () => {
    const first = await import('./paddle-tracking');
    const original = await first.startPaddleTracking(route, null, 'alice');
    vi.resetModules();
    const restored = await import('./paddle-tracking');
    const session = await restored.recoverPaddleTrackingSession();
    expect(session?.status).toBe('paused');
    expect(session?.interruptedAt).toBeTruthy();
    expect(session?.segments[0]).toHaveLength(1);
    expect(session?.pausedAt).toBe(original.lastRecordedAt);
    expect(mocks.stop).toHaveBeenCalledOnce();
  });
  it('keeps an active recording running when returning to the app in the same process', async () => {
    const tracking = await import('./paddle-tracking');
    await tracking.startPaddleTracking(route, null, 'alice');
    expect((await tracking.recoverPaddleTrackingSession())?.status).toBe('recording');
    expect(mocks.stop).not.toHaveBeenCalled();
  });
  it('retains stationary paddle time through a checkpoint and excludes the later interruption gap', async () => {
    const tracking = await import('./paddle-tracking');
    const original = await tracking.startPaddleTracking(route, null, 'alice');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(original.startedAt + 20000);
    try {
      await tracking.checkpointPaddleTrackingSession();
      vi.resetModules(); clock.mockReturnValue(original.startedAt + 90000);
      const restored = await import('./paddle-tracking');
      await restored.checkpointPaddleTrackingSession();
      const session = await restored.recoverPaddleTrackingSession();
      expect(session?.pausedAt).toBe(original.startedAt + 20000);
      expect((await restored.finishPaddleTracking())?.track?.elapsedSeconds).toBe(20);
    } finally { clock.mockRestore(); }
  });
  it('requests location again before resuming when the one-time permission expired', async () => {
    const tracking = await import('./paddle-tracking');
    await tracking.startPaddleTracking(route, null, 'alice');
    await tracking.pausePaddleTracking();
    mocks.permission.mockResolvedValue({ granted: false });
    const session = await tracking.resumePaddleTracking();
    expect(mocks.request).toHaveBeenCalledOnce();
    expect(session?.status).toBe('recording');
    expect(session?.segments).toHaveLength(2);
  });
  it('keeps the saved track paused when renewed permission is denied', async () => {
    const tracking = await import('./paddle-tracking');
    await tracking.startPaddleTracking(route, null, 'alice');
    await tracking.pausePaddleTracking();
    mocks.permission.mockResolvedValue({ granted: false }); mocks.request.mockResolvedValue({ granted: false });
    await expect(tracking.resumePaddleTracking()).rejects.toThrow('Allow location');
    expect((await tracking.readPaddleTrackingSession())?.status).toBe('paused');
    expect(mocks.start).toHaveBeenCalledOnce();
  });
});

it('compacts at the same accepted point across a multi-location delivery and a restored session', async () => {
  const tracking = await import('./paddle-tracking');
  const original = await tracking.startPaddleTracking(route, null, 'alice');
  const first = original.lastPoint!;
  const segments = Array.from({ length: 100 }, () => Array.from({ length: 60 }, (_, i) => ({ ...first, timestamp: first.timestamp - 59 + i })));
  mocks.values.set(tracking.PADDLE_TRACK_STORAGE_KEY, JSON.stringify({ ...original, segments }));
  const deliver = mocks.defineTask.mock.calls[0][1];
  const locations = Array.from({ length: 3 }, (_, i) => ({
    coords: { latitude: first.latitude + (i + 1) * 0.0001, longitude: first.longitude, accuracy: 5 },
    timestamp: first.timestamp + (i + 1) * 10_000,
  }));
  await deliver({ data: { locations: [locations[2], locations[0], locations[1]] } });
  const saved = (await tracking.readPaddleTrackingSession())!;
  const compact = (points: typeof segments[number]) => points.filter((_, i) => i === 0 || i === points.length - 1 || i % 2 === 0);
  const point = (location: typeof locations[number]) => ({ latitude: location.coords.latitude, longitude: location.coords.longitude, timestamp: location.timestamp });
  expect(saved.segments.slice(0, -1)).toEqual(segments.slice(0, -1).map(compact));
  expect(saved.segments.at(-1)).toEqual([...compact([...segments[99], point(locations[0])]), ...locations.slice(1).map(point)]);
  expect(saved.lastPoint).toEqual(point(locations[2]));
});
