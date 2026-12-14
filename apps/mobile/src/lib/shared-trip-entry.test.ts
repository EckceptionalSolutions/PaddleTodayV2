import { beforeEach, expect, it, vi } from 'vitest';

const vault = vi.hoisted(() => new Map<string, string>());
const preferences = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: vi.fn(async (key: string) => preferences.get(key) ?? null),
  setItem: vi.fn(async (key: string, value: string) => { preferences.set(key, value); }),
} }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-crypto', async () => ({ randomUUID: (await import('node:crypto')).randomUUID }));
vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  setItemAsync: vi.fn(async (key: string, value: string) => { vault.set(key, value); }),
  getItemAsync: vi.fn(async (key: string) => vault.get(key) ?? null),
  deleteItemAsync: vi.fn(async (key: string) => { vault.delete(key); }),
}));

const id = 'test-trip-1234567890';
const token = 'A'.repeat(64);
const url = 'https://paddletoday.com/trips/?id=' + id + '#view=' + token;
const first = '/trips?id=' + id + '&view=' + token;
const second = '/trips?id=' + id + '2&invite=' + 'B'.repeat(64);
beforeEach(() => { vault.clear(); preferences.clear(); vi.resetModules(); });

it('recovers only the opaque native destination across restarts and removes expired data', async () => {
  const { redirectSystemPath } = await import('../../app/+native-intent');
  const route = await redirectSystemPath({ path: url, initial: true });
  const handle = route.split('=')[1];
  expect(route).not.toContain(token);
  expect(route).not.toContain(id);
  vi.resetModules();
  const { readSharedTrip, safeTripReturn } = await import('./shared-trip-entry');
  expect(safeTripReturn(route)).toBe(route);
  expect(safeTripReturn('/trips?shared=' + token)).toBeNull();
  const restored = await readSharedTrip(handle);
  expect(restored).toMatchObject({ id, mode: 'view', token });
  expect(await readSharedTrip(handle, restored!.expires)).toBeNull();
  expect(vault.size).toBe(0);
});

it('supersedes the original destination and rejects conflicting keys', async () => {
  const { redirectSystemPath } = await import('../../app/+native-intent');
  const old = await redirectSystemPath({ path: url, initial: true });
  const path = 'paddletoday://trips?id=' + id + '2#invite=' + token;
  const next = await redirectSystemPath({ path, initial: false });
  vi.resetModules();
  const { readSharedTrip } = await import('./shared-trip-entry');
  expect(await readSharedTrip(old.split('=')[1])).toBeNull();
  expect(await readSharedTrip(next.split('=')[1])).toMatchObject({ id: id + '2', mode: 'invite' });
  const restarted = await import('../../app/+native-intent');
  expect(await restarted.redirectSystemPath({ path: url + '&view=' + token, initial: false })).toBe('/trips?shared=invalid');
  expect(vault.size).toBe(0);
});

it.each([true, false])('preserves an in-memory replacement when writing fails (cleanup works: %s)', async cleanup => {
  const { stageSharedTrip, readSharedTrip } = await import('./shared-trip-entry');
  const old = (await stageSharedTrip(first)).split('=')[1];
  const store = await import('expo-secure-store');
  vi.mocked(store.setItemAsync).mockRejectedValueOnce(Error('full'));
  if (!cleanup) vi.mocked(store.deleteItemAsync).mockRejectedValueOnce(Error('locked'));
  const next = (await stageSharedTrip(second)).split('=')[1];
  expect(await readSharedTrip(old)).toBeNull();
  expect(await readSharedTrip(next)).toMatchObject({ id: id + '2', mode: 'invite' });
  expect(vault.size).toBe(cleanup ? 0 : 1);
  // If both operations failed, a subsequent successful write can still retire the old link.
  const retry = !cleanup && (await stageSharedTrip(second)).split('=')[1];
  vi.resetModules();
  const restarted = await import('./shared-trip-entry');
  expect(await restarted.readSharedTrip(old)).toBeNull();
  expect(await restarted.readSharedTrip(next)).toBeNull();
  if (retry) expect(await restarted.readSharedTrip(retry)).toMatchObject({ id: id + '2' });
});

it.each(['malformed', 'discard'])('never restores a cleared link after failed deletion (%s)', async reason => {
  const { stageSharedTrip, readSharedTrip, discardSharedTrip } = await import('./shared-trip-entry');
  const handle = (await stageSharedTrip(first)).split('=')[1];
  vi.mocked((await import('expo-secure-store')).deleteItemAsync).mockRejectedValueOnce(Error('locked'));
  if (reason === 'malformed') expect(await stageSharedTrip('/trips?shared=invalid')).toBe('/trips?shared=invalid');
  else await discardSharedTrip(handle);
  expect(vault.size).toBe(1);
  expect(await readSharedTrip(handle)).toBeNull();
  vi.resetModules();
  const restarted = await import('./shared-trip-entry');
  expect(await restarted.readSharedTrip(handle)).toBeNull();
});

it('ignores stale cleanup after relaunch, even before the replacement is opened', async () => {
  const { stageSharedTrip } = await import('./shared-trip-entry');
  const old = (await stageSharedTrip(first)).split('=')[1];
  const next = (await stageSharedTrip(second)).split('=')[1];
  vi.resetModules();
  const { discardSharedTrip, readSharedTrip } = await import('./shared-trip-entry');
  await discardSharedTrip(old);
  expect(await readSharedTrip(next)).toMatchObject({ id: id + '2' });
  await discardSharedTrip(old);
  expect(vault.size).toBe(1);
  await discardSharedTrip(next);
  expect(vault.size).toBe(0);
});

it('retries a locked vault but rejects a delayed read after a newer link arrives', async () => {
  const initial = await import('./shared-trip-entry');
  const old = (await initial.stageSharedTrip(first)).split('=')[1];
  vi.resetModules();
  const { readSharedTrip, stageSharedTrip } = await import('./shared-trip-entry');
  const read = vi.mocked((await import('expo-secure-store')).getItemAsync);
  read.mockRejectedValueOnce(Error('locked'));
  expect(await readSharedTrip(old)).toBeUndefined();
  let release!: () => void;
  let started!: () => void;
  const reading = new Promise<void>(resolve => { started = resolve; });
  read.mockImplementationOnce(key => new Promise(resolve => {
    const value = vault.get(key) ?? null;
    release = () => resolve(value);
    started();
  }));
  const pending = readSharedTrip(old);
  await reading;
  const next = (await stageSharedTrip(second)).split('=')[1];
  release();
  expect(await pending).toBeNull();
  expect(await readSharedTrip(next)).toMatchObject({ id: id + '2' });
});

it('blocks the previous link after a restart when both secure replacement and cleanup fail', async () => {
  const { stageSharedTrip, readSharedTrip } = await import('./shared-trip-entry');
  const old = (await stageSharedTrip(first)).split('=')[1];
  const store = await import('expo-secure-store');
  vi.mocked(store.setItemAsync).mockRejectedValueOnce(Error('locked'));
  vi.mocked(store.deleteItemAsync).mockRejectedValueOnce(Error('locked'));
  const next = (await stageSharedTrip(second)).split('=')[1];
  expect(await readSharedTrip(next)).toMatchObject({ mode: 'invite' });
  expect(vault.size).toBe(1);
  vi.resetModules();
  const restarted = await import('./shared-trip-entry');
  expect(await restarted.readSharedTrip(old)).toBeNull();
  expect(await restarted.readSharedTrip(next)).toBeNull();
  expect([...preferences.values()]).toEqual([next]);
});

it('distinguishes a locked store from an expired link and retries the same handle', async () => {
  const { stageSharedTrip } = await import('./shared-trip-entry');
  const handle = (await stageSharedTrip(second)).split('=')[1];
  vi.resetModules();
  const restarted = await import('./shared-trip-entry');
  vi.mocked((await import('expo-secure-store')).getItemAsync).mockRejectedValueOnce(Error('locked'));
  expect(await restarted.readSharedTrip(handle)).toBeUndefined();
  expect(await restarted.readSharedTrip(handle)).toMatchObject({ mode: 'invite', id: id + '2' });
});

it('does not expose a paired entry when reading preferences fails or the marker disappears', async () => {
  const { stageSharedTrip } = await import('./shared-trip-entry');
  const handle = (await stageSharedTrip(first)).split('=')[1];
  expect([...preferences.values()]).toEqual([handle]);
  vi.resetModules();
  const restarted = await import('./shared-trip-entry');
  const storage = (await import('@react-native-async-storage/async-storage')).default;
  vi.mocked(storage.getItem).mockRejectedValueOnce(Error('busy'));
  expect(await restarted.readSharedTrip(handle)).toBeUndefined();
  expect(await restarted.readSharedTrip(handle)).toMatchObject({ id });
  preferences.clear();
  vi.resetModules();
  expect(await (await import('./shared-trip-entry')).readSharedTrip(handle)).toBeNull();
});

it('keeps pre-update links usable until replaced and ignores a corrupt vault', async () => {
  const handle = '11b14859-a740-49fc-997c-680ae621c3f8';
  const key = 'paddletoday.pending-share.v1';
  vault.set(key, JSON.stringify({ handle, id, mode: 'view', token, expires: Date.now() + 30_000 }));
  const { readSharedTrip, stageSharedTrip } = await import('./shared-trip-entry');
  expect(await readSharedTrip(handle)).toMatchObject({ id, mode: 'view' });
  const next = (await stageSharedTrip(second)).split('=')[1];
  vault.set(key, '{');
  vi.resetModules();
  expect(await (await import('./shared-trip-entry')).readSharedTrip(next)).toBeNull();
});

it('attempts secure deletion even when writing the cleared marker fails', async () => {
  const { stageSharedTrip, discardSharedTrip } = await import('./shared-trip-entry');
  const handle = (await stageSharedTrip(first)).split('=')[1];
  const storage = (await import('@react-native-async-storage/async-storage')).default;
  vi.mocked(storage.setItem).mockRejectedValueOnce(Error('busy'));
  await discardSharedTrip(handle);
  expect(vault.size).toBe(0);
  vi.resetModules();
  expect(await (await import('./shared-trip-entry')).readSharedTrip(handle)).toBeNull();
});

it('retains only the current session when a replacement cannot save its new handle', async () => {
  const { stageSharedTrip, readSharedTrip } = await import('./shared-trip-entry');
  const old = (await stageSharedTrip(first)).split('=')[1];
  const storage = (await import('@react-native-async-storage/async-storage')).default;
  vi.mocked(storage.setItem).mockRejectedValueOnce(Error('busy'));
  const next = (await stageSharedTrip(second)).split('=')[1];
  expect(await readSharedTrip(next)).toMatchObject({ mode: 'invite' });
  vi.resetModules();
  const restarted = await import('./shared-trip-entry');
  expect(await restarted.readSharedTrip(old)).toBeNull();
  expect(await restarted.readSharedTrip(next)).toBeNull();
});

it('leaves web handoffs in tab storage only', async () => {
  const tab = new Map<string, string>();
  const { Platform } = await import('react-native');
  const previous = Platform.OS;
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => tab.get(key) ?? null,
    setItem: (key: string, value: string) => tab.set(key, value),
    removeItem: (key: string) => tab.delete(key),
  });
  try {
    Object.assign(Platform, { OS: 'web' });
    const { stageSharedTrip } = await import('./shared-trip-entry');
    const handle = (await stageSharedTrip(second)).split('=')[1];
    vi.resetModules();
    const restarted = await import('./shared-trip-entry');
    expect(await restarted.readSharedTrip(handle)).toMatchObject({ mode: 'invite' });
    expect(tab.size).toBe(1);
    await restarted.discardSharedTrip(handle);
    expect(tab.size + vault.size + preferences.size).toBe(0);
  } finally {
    Object.assign(Platform, { OS: previous });
    vi.unstubAllGlobals();
  }
});
