import { createHash, randomUUID } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
import { tripDeviceStorage as storage } from './trip-device-storage';

const { values, files, root } = vi.hoisted(() => ({
  values: new Map<string, string>(),
  files: new Map<string, string>(),
  root: { current: '' as string | null },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: async (key: string) => values.get(key) ?? null,
  setItem: async (key: string, value: string) => { values.set(key, value); },
  removeItem: async (key: string) => { values.delete(key); },
  getAllKeys: async () => [...values.keys()],
} }));
vi.mock('expo-crypto', async () => {
  const crypto = await import('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'sha256' },
    digestStringAsync: async (algorithm: string, value: string) => crypto.createHash(algorithm).update(value).digest('hex'),
    randomUUID: crypto.randomUUID,
  };
});
vi.mock('expo-file-system/legacy', () => ({
  get documentDirectory() { return root.current; },
  makeDirectoryAsync: async () => {},
  readAsStringAsync: async (path: string) => {
    if (!files.has(path)) throw new Error('Missing file');
    return files.get(path);
  },
  writeAsStringAsync: async (path: string, value: string) => { files.set(path, value); },
  deleteAsync: async (path: string) => { files.delete(path); },
  getInfoAsync: async () => ({ exists: true }),
  readDirectoryAsync: async (path: string) => [...files.keys()].filter(k => k.startsWith(path)).map(k => k.slice(path.length)),
}));

const account = 'paddletoday:trips:v1:account-a';
const previous = 'file:///var/mobile/Containers/Data/Application/old/Documents/';
const current = 'file:///var/mobile/Containers/Data/Application/current/Documents/';
const directory = 'paddletoday-trips/';
const large = 'a'.repeat(131073);

function legacy(key: string, owner = account) {
  const name = createHash('sha256').update(owner).digest('hex') + '-' + randomUUID() + '.json';
  const raw = JSON.stringify({ tripFile: previous + directory + name });
  values.set(key, raw);
  files.set(current + directory + name, large);
  return { name, raw };
}

beforeEach(() => {
  values.clear();
  files.clear();
  root.current = current;
});

it.each([['trip', ''], ['photo', ':photo:local:0'], ['editor', ':editor']])('reads a moved 1.1.9 %s file without rewriting its reference', async (_, suffix) => {
  const key = account + suffix;
  const { raw } = legacy(key);
  expect(await storage.getItem(key)).toBe(large);
  expect(values.get(key)).toBe(raw);
  await storage.removeItem(key);
  expect(files.size).toBe(0);
  expect(values.has(key)).toBe(false);
});

it('writes only a file name and resolves it again after another move', async () => {
  await storage.setItem(account, large);
  const { tripFile } = JSON.parse(values.get(account)!);
  expect(tripFile).not.toContain('/');
  const path = current + directory + tripFile;
  expect(files.get(path)).toBe(large);
  files.clear();
  root.current = 'file:///new/Documents/';
  files.set(root.current + directory + tripFile, large);
  expect(await storage.getItem(account)).toBe(large);
  await storage.setItem(account, 'smaller');
  expect(files.size).toBe(0);
  expect(await storage.getItem(account)).toBe('smaller');
});

it('replaces a legacy Android photo without disturbing a second photo', async () => {
  const key = account + ':photo:one:0';
  const other = account + ':photo:two:0';
  const { name } = legacy(key);
  root.current = 'file:///data/user/0/com.paddletoday.mobile/files/';
  const oldPath = root.current + directory + name;
  files.clear();
  files.set(oldPath, 'first image');
  values.set(key, JSON.stringify({ tripFile: oldPath }));
  await storage.setItem(other, 'another image');
  expect(await storage.getItem(key)).toBe('first image');
  await storage.setItem(key, 'new image');
  expect(files.has(oldPath)).toBe(false);
  expect(await storage.getItem(key)).toBe('new image');
  expect(await storage.getItem(other)).toBe('another image');
});

it('keeps guest files separate while clearing all files for the previous account', async () => {
  const guest = 'paddletoday:trip-guest-editor';
  legacy(guest, guest);
  legacy(account);
  legacy(account + ':editor');
  legacy(account + ':photo:local:0');
  await storage.clearAccount(account);
  expect([...values.keys()]).toEqual([guest]);
  expect(files.size).toBe(1);
  expect(await storage.getItem(guest)).toBe(large);
});

it('refuses cross-account references, malformed names and unrelated locations without changing files', async () => {
  const { name } = legacy(account);
  const path = current + directory + name;
  const other = 'paddletoday:trips:v1:account-b';
  for (const [key, tripFile] of [[other, path], [other, name], [account, '../' + name],
    [account, 'file:///other/' + name], [account, previous + directory + '../' + name],
    [account, previous + directory + name + '?query'], [account, 'https://example.invalid/Documents/' + directory + name]] as const) {
    const raw = JSON.stringify({ tripFile });
    values.set(key, raw);
    await expect(storage.getItem(key)).rejects.toThrow();
    await expect(storage.removeItem(key)).rejects.toThrow();
    await expect(storage.setItem(key, 'replace')).rejects.toThrow();
    expect(values.get(key)).toBe(raw);
    expect(files.get(path)).toBe(large);
  }
});

it('does not discard a reference on temporary directory or file unavailability', async () => {
  const { raw } = legacy(account);
  root.current = null;
  await expect(storage.getItem(account)).rejects.toThrow();
  root.current = current;
  files.clear();
  await expect(storage.getItem(account)).rejects.toThrow();
  expect(values.get(account)).toBe(raw);
});
