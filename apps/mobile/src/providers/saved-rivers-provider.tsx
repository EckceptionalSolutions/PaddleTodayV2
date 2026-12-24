import { isSavedLandingPair, type SyncedRoute } from '@paddletoday/api-contract';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PropsWithChildren } from 'react';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { trackAppEvent } from '../lib/observability';
import { isRecord, parseJson } from '../lib/storage';
import { requestAccountBackup } from '../lib/account-backup';
import { subscribeSavedRoutesChanged } from '../lib/account-storage-events';
import { MotionReveal } from '../components/motion-reveal';
import { useReducedMotion } from '../hooks/use-reduced-motion';

const STORAGE_KEY = 'paddletoday:saved-rivers';

export type SavedRiverRecord = SyncedRoute;

interface SavedRiversContextValue {
  isHydrated: boolean;
  hasLoadError: boolean;
  savedRivers: SavedRiverRecord[];
  isSaved: (slug: string) => boolean;
  isUpdatingSavedRiver: (slug: string) => boolean;
  saveForLater: (river: Omit<SavedRiverRecord, 'savedAt'>) => Promise<void>;
  toggleSavedRiver: (river: Omit<SavedRiverRecord, 'savedAt'>) => Promise<void>;
  updateSavedRiverNotes: (slug: string, notes: string) => Promise<boolean>;
}

const SavedRiversContext = createContext<SavedRiversContextValue | null>(null);

export function SavedRiversProvider({ children }: PropsWithChildren) {
  const reducedMotion = useReducedMotion();
  const [savedRivers, setSavedRivers] = useState<SavedRiverRecord[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const current = useRef<SavedRiverRecord[]>([]);
  const hydrated = useRef(false);
  const hydrationInFlight = useRef(false);
  const reloadRequested = useRef(false);
  const [loadError, setLoadError] = useState(false);
  const [retryingLoad, setRetryingLoad] = useState(false);
  const queue = useRef(Promise.resolve());
  const pendingSlugs = useRef(new Set<string>());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [feedback, setFeedback] = useState<{ message: string; bookmarked?: boolean; removed?: SavedRiverRecord } | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!feedback || feedback.removed) return;
    const timer = setTimeout(() => setFeedback(null), 6000);
    return () => clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    void hydrateSavedRivers();
    return subscribeSavedRoutesChanged(() => { void hydrateSavedRivers(); });
  }, []);

  async function hydrateSavedRivers() {
    if (hydrationInFlight.current) { reloadRequested.current = true; return; }
    hydrationInFlight.current = true;
    setRetryingLoad(true);
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed = parseJson(raw);
      if (raw !== null && (!Array.isArray(parsed) || !parsed.every(isSavedRiverRecord))) {
        throw new Error('Saved routes could not be read.');
      }
      if (parsed === null || Array.isArray(parsed)) {
        current.current = uniqueSavedRiversBySlug((Array.isArray(parsed) ? parsed : []).filter(isSavedRiverRecord).map((river) => ({
          ...river, notes: typeof river.notes === 'string' ? river.notes.slice(0, 2000) : undefined,
        })).sort(sortSavedRiversByRecency));
        setSavedRivers(current.current);
      }
      hydrated.current = true;
      setLoadError(false);
      setFeedback(null);
    } catch {
      // A failed read must not authorize overwriting an existing saved list.
      hydrated.current = false;
      setLoadError(true);
    } finally {
      hydrationInFlight.current = false;
      setRetryingLoad(false);
      setIsHydrated(true);
      if (reloadRequested.current) {
        reloadRequested.current = false;
        void hydrateSavedRivers();
      }
    }
  }

  function updateSavedRivers(river: Omit<SavedRiverRecord, 'savedAt'>, restore?: SavedRiverRecord, wait = false) {
    if (pendingSlugs.current.has(river.slug)) return queue.current;
    pendingSlugs.current.add(river.slug);
    setPending(new Set(pendingSlugs.current));
    queue.current = queue.current.then(async () => {
      if (!hydrated.current) {
        setFeedback({ message: 'Saved routes are still loading. Please try again.' });
        return;
      }
      const original = current.current.find((item) => item.slug === river.slug);
      if (wait && original) return;
      const next = restore
        ? (original ? current.current : [...current.current, restore].sort(sortSavedRiversByRecency))
        : buildNextSavedRivers(current.current, river);
      try {
        if (!original && river.landings !== undefined && !isSavedLandingPair(river.landings)) {
          throw new Error('Invalid bookmark landings.');
        }
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        requestAccountBackup();
        current.current = next;
        setSavedRivers(next);
        setFeedback(restore ? { message: `${river.name} restored to Saved routes.` } : original
          ? { message: `${river.name} removed from Saved routes.`, removed: original }
          : { message: `${river.name} saved.`, bookmarked: true });
        if (!restore || !original) {
          if (wait) trackAppEvent('decision_wait');
          trackAppEvent('saved_river_toggled', { saved: restore ? true : !original });
          trackAppEvent(restore ? 'route_save_restored' : original ? 'route_save_removed' : 'route_save_added');
        }
      } catch {
        trackAppEvent('route_save_failed');
        setFeedback({ message: 'Could not update Saved routes. Please try again.', removed: restore });
      }
    }).finally(() => {
      pendingSlugs.current.delete(river.slug);
      setPending(new Set(pendingSlugs.current));
    });
    return queue.current;
  }

  function toggleSavedRiver(river: Omit<SavedRiverRecord, 'savedAt'>) {
    return updateSavedRivers(river);
  }

  function updateSavedRiverNotes(slug: string, notes: string) {
    const result = queue.current.then(async () => {
      if (!hydrated.current || notes.length > 2000 || !current.current.some((item) => item.slug === slug)) return false;
      const next = current.current.map((item) => item.slug === slug ? { ...item, notes: notes.trim() || undefined } : item);
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        requestAccountBackup();
        current.current = next;
        setSavedRivers(next);
        setFeedback({ message: notes.trim() ? 'Personal note saved.' : 'Personal note removed.' });
        return true;
      } catch {
        return false;
      }
    });
    queue.current = result.then(() => {});
    return result;
  }

  const savedSlugs = useMemo(() => new Set(savedRivers.map(river => river.slug)), [savedRivers]);
  const value = useMemo<SavedRiversContextValue>(
    () => ({
      isHydrated,
      hasLoadError: loadError,
      savedRivers,
      isSaved: (slug) => savedSlugs.has(slug),
      isUpdatingSavedRiver: (slug) => pending.has(slug),
      saveForLater: river => updateSavedRivers(river, undefined, true),
      toggleSavedRiver,
      updateSavedRiverNotes,
    }),
    [isHydrated, loadError, savedRivers, savedSlugs, pending]
  );

  return (
    <SavedRiversContext.Provider value={value}>
      {children}
      {loadError || feedback ? (
        <MotionReveal replayKey={loadError ? 'storage-error' : feedback?.message} reducedMotion={reducedMotion}
          style={[feedbackStyles.panel, { bottom: 80 + insets.bottom }]}>
          <Text accessibilityLiveRegion="polite" role="status" style={feedbackStyles.message}>{loadError ? 'Could not load Saved routes from this device. Retry loading before changing your saved list.' : feedback?.message}</Text>
          <View style={feedbackStyles.actions}>
            {loadError ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Retry loading saved routes" disabled={retryingLoad} aria-busy={retryingLoad} accessibilityState={{ disabled: retryingLoad, busy: retryingLoad }} style={feedbackStyles.button} onPress={() => void hydrateSavedRivers()}>
                <Text style={feedbackStyles.label}>{retryingLoad ? 'Loading…' : 'Retry loading'}</Text>
              </Pressable>
            ) : feedback?.removed ? (
              <Pressable accessibilityRole="button" disabled={pending.has(feedback.removed.slug)} aria-busy={pending.has(feedback.removed.slug)} accessibilityState={{ disabled: pending.has(feedback.removed.slug), busy: pending.has(feedback.removed.slug) }} style={feedbackStyles.button} onPress={() => void updateSavedRivers(feedback.removed!, feedback.removed)}>
                <Text style={feedbackStyles.label}>{pending.has(feedback.removed.slug) ? 'Restoring…' : 'Undo'}</Text>
              </Pressable>
            ) : feedback?.bookmarked ? (
              <Pressable accessibilityRole="button" style={feedbackStyles.button} onPress={() => {
                setFeedback(null);
                router.push({ pathname: '/saved', params: { tab: 'routes' } });
              }}>
                <Text style={feedbackStyles.label}>Open Saved</Text>
              </Pressable>
            ) : null}
            {!loadError ? <Pressable accessibilityRole="button" style={feedbackStyles.button} onPress={() => setFeedback(null)}>
              <Text style={feedbackStyles.label}>Dismiss</Text>
            </Pressable> : null}
          </View>
        </MotionReveal>
      ) : null}
    </SavedRiversContext.Provider>
  );
}

export function useSavedRivers() {
  const context = useContext(SavedRiversContext);
  if (!context) {
    throw new Error('useSavedRivers must be used within SavedRiversProvider.');
  }

  return context;
}

function buildNextSavedRivers(
  current: SavedRiverRecord[],
  river: Omit<SavedRiverRecord, 'savedAt'>
) {
  const exists = current.some((item) => item.slug === river.slug);
  return exists
    ? current.filter((item) => item.slug !== river.slug)
    : [{ ...river, savedAt: new Date().toISOString() }, ...current];
}

function isSavedRiverRecord(value: unknown): value is SavedRiverRecord {
  return (
    isRecord(value) &&
    typeof value.slug === 'string' &&
    (value.landings === undefined || isSavedLandingPair(value.landings)) &&
    typeof value.name === 'string' &&
    typeof value.reach === 'string' &&
    typeof value.savedAt === 'string'
  );
}

function sortSavedRiversByRecency(left: SavedRiverRecord, right: SavedRiverRecord) {
  return right.savedAt.localeCompare(left.savedAt);
}

function uniqueSavedRiversBySlug(rivers: SavedRiverRecord[]) {
  const seen = new Set<string>();
  return rivers.filter((river) => {
    if (seen.has(river.slug)) {
      return false;
    }

    seen.add(river.slug);
    return true;
  });
}

const feedbackStyles = StyleSheet.create({
  panel: { position: 'absolute', left: 16, right: 16, zIndex: 100, backgroundColor: '#163a3a', borderRadius: 14, padding: 14, gap: 8, elevation: 8 },
  message: { color: '#ffffff', fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 12 },
  button: { minHeight: 44, minWidth: 60, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  label: { color: '#ffffff', fontWeight: '700' },
});
