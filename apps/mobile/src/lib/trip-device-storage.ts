import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Files from 'expo-file-system/legacy';

const queues = new Map<string, Promise<unknown>>();
function serial<T>(key: string, action: () => Promise<T>) {
  const work = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(action);
  queues.set(key, work);
  void work.finally(() => { if (queues.get(key) === work) queues.delete(key); }).catch(() => {});
  return work;
}
function segments(raw: string | null): string[] | null {
  if (!raw?.startsWith('{"tripSegments":')) return null;
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed.tripSegments) || !parsed.tripSegments.every((k: unknown) => typeof k === 'string')) throw new Error('Saved trip storage could not be read.');
  return parsed.tripSegments;
}
function accountDigest(key: string) {
  const accountKey = key.split(':photo:')[0]!.replace(/:editor$/, '');
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, accountKey);
}

function tripDirectory() {
  if (!Files.documentDirectory) throw new Error('Device storage is unavailable.');
  return Files.documentDirectory + 'paddletoday-trips/';
}

async function fileReference(key: string, raw: string | null) {
  if (!raw?.startsWith('{"tripFile":')) return null;
  const value: unknown = JSON.parse(raw).tripFile;
  const directory = tripDirectory();
  const invalid = () => new Error('Saved trip storage could not be read.');
  if (typeof value !== 'string') throw invalid();

  // Older releases persisted an absolute URI. iOS can move Documents on
  // upgrade. Never read or delete through the old path, even if it exists.
  const split = value.lastIndexOf('/') + 1;
  const prefix = value.slice(0, split);
  const name = value.slice(split);
  if (prefix && prefix !== directory) {
    const legacy = prefix.startsWith('file:///') && prefix.endsWith('/Documents/paddletoday-trips/');
    if (!legacy || /[?#]/.test(prefix) || prefix.split('/').includes('..')) throw invalid();
  }
  if (!/^[a-f0-9]{64}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/.test(name) ||
      !name.startsWith((await accountDigest(key)) + '-')) throw invalid();
  return directory + name;
}

/** Keep photos and large state out of Android's SQLite row/database limits. */
export const tripDeviceStorage = {
  getItem(key: string) {
    return serial(key, async () => {
      const raw = await AsyncStorage.getItem(key);
      const file = await fileReference(key, raw), parts = segments(raw);
      if (file) return Files.readAsStringAsync(file);
      if (!parts) return raw;
      const values = await AsyncStorage.multiGet(parts);
      if (values.some(([, v]) => v === null)) throw new Error('Saved trip storage is incomplete. Nothing was overwritten.');
      return values.map(([, v]) => v).join('');
    });
  },
  setItem(key: string, value: string) {
    return serial(key, async () => {
      const raw = await AsyncStorage.getItem(key);
      const old = segments(raw), oldFile = await fileReference(key, raw);
      if (value.length <= 131072 && !key.includes(':photo:')) await AsyncStorage.setItem(key, value);
      else {
        const directory = tripDirectory();
        await Files.makeDirectoryAsync(directory, { intermediates: true });
        const name = (await accountDigest(key)) + '-' + Crypto.randomUUID() + '.json';
        await Files.writeAsStringAsync(directory + name, value);
        await AsyncStorage.setItem(key, JSON.stringify({ tripFile: name }));
      }
      if (old) await AsyncStorage.multiRemove(old).catch(() => {});
      if (oldFile) await Files.deleteAsync(oldFile, { idempotent: true }).catch(() => {});
    });
  },
  removeItem(key: string) {
    return serial(key, async () => {
      const raw = await AsyncStorage.getItem(key);
      const old = segments(raw), oldFile = await fileReference(key, raw);
      await AsyncStorage.removeItem(key);
      if (old) await AsyncStorage.multiRemove(old);
      if (oldFile) await Files.deleteAsync(oldFile, { idempotent: true });
    });
  },
  async clearAccount(storageKey: string) {
    const belongs = (key: string) => key === storageKey || key.startsWith(storageKey + ':');
    // An editor can be writing its first value and have no persisted key yet.
    // Capture queued keys before listing storage. Per-key serialization puts
    // removal after the last write, even when that write rejects.
    const keys = new Set([...queues.keys()].filter(belongs));
    for (const key of await AsyncStorage.getAllKeys()) if (belongs(key)) keys.add(key);
    for (const key of keys) await tripDeviceStorage.removeItem(key);
    if (!Files.documentDirectory) return;
    const directory = tripDirectory();
    if (!(await Files.getInfoAsync(directory)).exists) return;
    const prefix = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, storageKey);
    for (const name of await Files.readDirectoryAsync(directory)) {
      if (name.startsWith(prefix + '-') && /^[a-f0-9-]+\.json$/.test(name)) await Files.deleteAsync(directory + name, { idempotent: true });
    }
  },
};
