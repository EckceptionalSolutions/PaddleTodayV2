import { beforeEach, expect, it, vi } from 'vitest';

const vault = vi.hoisted(() => new Map<string, string>());
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-crypto', async () => ({ randomUUID: (await import('node:crypto')).randomUUID }));
vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  setItemAsync: async (key: string, value: string) => { vault.set(key, value); },
  getItemAsync: async (key: string) => vault.get(key) ?? null,
  deleteItemAsync: async (key: string) => { vault.delete(key); },
}));

const id = 'test-trip-1234567890';
const token = 'A'.repeat(64);
const url = 'https://paddletoday.com/trips/?id=' + id + '#view=' + token;
beforeEach(() => { vault.clear(); vi.resetModules(); });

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
