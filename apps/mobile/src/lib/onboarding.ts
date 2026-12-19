import AsyncStorage from '@react-native-async-storage/async-storage';

export const WELCOME_COMPLETED_STORAGE_KEY = 'paddletoday:welcome-completed:v1';
export const WELCOME_CHOICE_STORAGE_KEY = 'paddletoday:welcome-choice:v1';
export const ACCOUNT_BACKUP_INVITATION_DISMISSED_KEY = 'paddletoday:account-backup-invitation-dismissed:v1';
export const PENDING_LAUNCH_TARGET_KEY = 'paddletoday:pending-launch-target:v1';
const LEGACY_TRIP_INTENT_STORAGE_KEY = 'paddletoday:trip-intent:v1';
const ONBOARDING_STORAGE_MIGRATED_KEY = 'paddletoday:onboarding-storage-migrated:v2';
const FIRST_ROUTE_OPEN_PENDING_KEY = 'paddletoday:first-route-open-pending:v1';

export async function hasCompletedWelcome() {
  return (await AsyncStorage.getItem(WELCOME_COMPLETED_STORAGE_KEY)) === '1';
}

export async function completeWelcome(options: { trackFirstRouteOpen?: boolean; choice?: 'guest' | 'account' } = {}) {
  const writes = [AsyncStorage.setItem(WELCOME_COMPLETED_STORAGE_KEY, '1')];
  if (options.choice) writes.push(AsyncStorage.setItem(WELCOME_CHOICE_STORAGE_KEY, options.choice));
  if (options.trackFirstRouteOpen) {
    // Analytics metadata must not prevent entering the app after progress saves.
    writes.push(AsyncStorage.setItem(FIRST_ROUTE_OPEN_PENDING_KEY, '1').catch(() => {}));
  }
  await Promise.all(writes);
}

export async function resetWelcome() {
  await AsyncStorage.removeItem(WELCOME_COMPLETED_STORAGE_KEY);
  await AsyncStorage.removeItem(WELCOME_CHOICE_STORAGE_KEY);
}

// Keep only the shared access pair through welcome. Route detail checks the
// current catalog and direction. A partial or malformed pair must still trigger
// its review prompt instead of silently selecting the full river.
export function riverWelcomeTarget(pathname: string, href: string) {
  if (!/^\/river\/[a-z0-9-]+$/.test(pathname)) return null;
  const query = href.split('#', 1)[0];
  if (!query.startsWith(pathname + '?')) return null;
  const params = new URLSearchParams(query.slice(pathname.length + 1));
  const starts = params.getAll('putin');
  const ends = params.getAll('takeout');
  if (!starts.length && !ends.length) return null;
  // Some catalog IDs use "landing name:latitude:longitude" rather than a slug.
  const valid = (values: string[]) => values.length === 1 && values[0].trim().length > 0
    && values[0].length <= 180 && !/[?#=\\\u0000-\u001f]/.test(values[0]);
  if (!valid(starts) || !valid(ends)) return pathname + '?putin=invalid';
  return pathname + '?' + new URLSearchParams({ putin: starts[0], takeout: ends[0] }).toString();
}

export function safeLaunchTarget(target: string | null | undefined): target is string {
  if (!target || !target.startsWith('/') || target.startsWith('//') || target.includes('\\')
    || /^\/(welcome|sign-in|auth\/callback)/.test(target)) return false;
  if (/^\/trips(?:[/?#]|$)/.test(target)) {
    return /^\/trips(?:\?(?:shared=(?:invalid|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})|id=[a-zA-Z0-9_-]{16,80}))?$/.test(target);
  }
  return !/[?#&](view|invite|token|emailLink)=/i.test(target);
}

export async function savePendingLaunchTarget(target: string) {
  if (!safeLaunchTarget(target)) return;
  await AsyncStorage.setItem(PENDING_LAUNCH_TARGET_KEY, target);
}

export async function consumePendingLaunchTarget() {
  const target = await AsyncStorage.getItem(PENDING_LAUNCH_TARGET_KEY);
  await AsyncStorage.removeItem(PENDING_LAUNCH_TARGET_KEY);
  return safeLaunchTarget(target) ? target : null;
}

export const TRIP_RETURN_KEY = 'paddletoday:trip-return';

// The sign-in screen owns navigation after local account setup. Consume both
// keys once, including old raw URLs which must never be restored.
export async function consumeAccountDestination(returnTo: string) {
  const pending = await consumePendingLaunchTarget();
  const trip = await AsyncStorage.getItem(TRIP_RETURN_KEY);
  if (trip) await AsyncStorage.removeItem(TRIP_RETURN_KEY);
  if (pending) return pending;
  if (returnTo === '/account' && trip?.startsWith('/trips?')) {
    if (trip === '/trips?') return '/trips';
    if (safeLaunchTarget(trip)) return trip;
  }
  return safeLaunchTarget(returnTo) ? returnTo : '/account';
}

export async function migrateOnboardingStorage() {
  try {
    if ((await AsyncStorage.getItem(ONBOARDING_STORAGE_MIGRATED_KEY)) === '1') {
      return;
    }

    await AsyncStorage.multiRemove([LEGACY_TRIP_INTENT_STORAGE_KEY]);
    await AsyncStorage.setItem(ONBOARDING_STORAGE_MIGRATED_KEY, '1');
  } catch {
    // This only removes obsolete preferences. Retry on the next launch.
  }
}

export async function consumeFirstRouteOpenPending() {
  try {
    if ((await AsyncStorage.getItem(FIRST_ROUTE_OPEN_PENDING_KEY)) !== '1') {
      return false;
    }

    await AsyncStorage.removeItem(FIRST_ROUTE_OPEN_PENDING_KEY);
    return true;
  } catch {
    return false;
  }
}
