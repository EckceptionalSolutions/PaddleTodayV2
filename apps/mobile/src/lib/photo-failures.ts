const retryAfterMs = 60_000;
const maxFailures = 128;
const failures = new Map<string, number>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

export function photoRecentlyFailed(uri: string) {
  return (failures.get(uri) ?? 0) > Date.now();
}

export function subscribePhotoFailures(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function scheduleExpiry() {
  if (timer !== undefined || !failures.size) return;
  const oldest = failures.values().next().value!;
  timer = setTimeout(() => {
    timer = undefined;
    const now = Date.now();
    for (const [uri, until] of failures) {
      if (until > now) break;
      failures.delete(uri);
    }
    for (const listener of listeners) listener();
    scheduleExpiry();
  }, Math.max(0, oldest - Date.now()));
}

export function markPhotoFailure(uri: string) {
  if (photoRecentlyFailed(uri)) return;
  failures.delete(uri);
  if (failures.size === maxFailures) failures.delete(failures.keys().next().value!);
  failures.set(uri, Date.now() + retryAfterMs);
  scheduleExpiry();
  for (const listener of listeners) listener();
}
