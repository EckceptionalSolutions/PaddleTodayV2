import { watch, type FSWatcher } from 'node:fs';
import { join } from 'node:path';

// Notifications are wake-ups only. Scan immediately after attaching, then
// rescan on changes and at least once per interval while the owner is idle.
export async function followPublications(source: string, until: number, signal: AbortSignal,
  scan: () => Promise<void>, intervalMs = 15_000) {
  let changed = false;
  let wake: (() => void) | undefined;
  let watcher: FSWatcher | undefined;
  const notify = () => { changed = true; wake?.(); };
  signal.addEventListener('abort', notify);
  try {
    try {
      watcher = watch(join(source, 'producer'), notify);
      watcher.on('error', () => { watcher?.close(); notify(); });
    } catch { /* The first export may not exist yet. Polling remains active. */ }
    while (!signal.aborted) {
      changed = false;
      await scan();
      if (signal.aborted || Date.now() >= until) return;
      if (changed) continue;
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, Math.min(intervalMs, until - Date.now()));
        wake = () => { clearTimeout(timer); resolve(); };
      });
      wake = undefined;
    }
  } finally {
    watcher?.close();
    signal.removeEventListener('abort', notify);
  }
}
