import { readCachedPayload } from './client-cache.js';
import { ageBoardSnapshot } from './board-snapshot-age.js';

async function accessBoard(mode, action) {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('paddletoday-explore', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('boards');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('boards', mode);
      const request = action(tx.objectStore('boards'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function readExploreBoard(key) {
  let entry;
  try { entry = await accessBoard('readonly', store => store.get(key)); }
  catch { /* Older site data may still be available. */ }
  const cached = entry ?? readCachedPayload(key);
  if (cached?.payload?.snapshotStatus === 'unavailable') return cached;
  return ageBoardSnapshot(cached);
}

export async function writeExploreBoard(key, payload) {
  const entry = { fetchedAt: Date.now(), payload };
  try { await accessBoard('readwrite', store => store.put(entry, key)); }
  catch { /* The current board remains usable when storage is unavailable. */ }
}
