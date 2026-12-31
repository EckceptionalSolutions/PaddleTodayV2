import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { advanceSavedRouteSnapshot, parseSavedRouteSnapshots, savedRouteSnapshot, type RiverSummaryApiItem, type SavedRouteSnapshots } from '@paddletoday/api-contract';
import { savedWatchlistDelta } from '../lib/saved-display';
import { routeDecisionCall } from '../lib/map-decision';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SavedRiverRecord } from '../providers/saved-rivers-provider';

function watchSnapshot(item: RiverSummaryApiItem) {
  const snapshot = savedRouteSnapshot(item);
  if (snapshot && routeDecisionCall(item) === 'unavailable') snapshot.score = null;
  return snapshot;
}

const KEY = 'paddletoday:saved-route-changes:v1';

// Keep the latest observation for tomorrow, separately from today's comparison.
function readHistory(raw: string | null, day: string) {
  const routes = parseSavedRouteSnapshots(raw);
  try {
    const stored = JSON.parse(raw || 'null');
    if (stored?.day === day && stored.version === 1) {
      return { day, routes, baseline: parseSavedRouteSnapshots(JSON.stringify({ version: 1, routes: stored.baseline })) };
    }
  } catch { /* Invalid history starts with an empty snapshot. */ }
  return { day, routes, baseline: { ...routes } };
}

let writes = Promise.resolve();
function persist(history: ReturnType<typeof readHistory>) {
  const raw = JSON.stringify({ version: 1, ...history });
  writes = writes.then(() => AsyncStorage.setItem(KEY, raw)).catch(() => {});
}

export function useSavedRouteChanges(saved: SavedRiverRecord[], rivers: RiverSummaryApiItem[], fresh: boolean) {
  const [history, setHistory] = useState<ReturnType<typeof readHistory> | null>(null);
  const [day, setDay] = useState(() => new Date().toDateString());
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout>;
    function syncDay() {
      clearTimeout(timer);
      const now = new Date();
      setDay(now.toDateString());
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(syncDay, midnight.getTime() - now.getTime() + 100);
    }
    syncDay();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') syncDay(); });
    return () => { clearTimeout(timer); listener.remove(); };
  }, []));

  useFocusEffect(useCallback(() => {
    let active = true;
    void writes.then(() => AsyncStorage.getItem(KEY)).then(raw => {
      if (active) setHistory(readHistory(raw, day));
    }).catch(() => { /* Leave unreadable history untouched. */ });
    return () => { active = false; setHistory(null); };
  }, [day]));

  const current = useMemo(() => {
    if (!history || history.day !== day || !fresh) return null;
    const lookup = new Map(rivers.map(river => [river.river.slug, river]));
    const routes: SavedRouteSnapshots = Object.create(null);
    const baseline: SavedRouteSnapshots = Object.create(null);
    const changes: Record<string, ReturnType<typeof savedWatchlistDelta>> = {};
    for (const { slug, savedAt } of saved) {
      const previous = history.routes[slug];
      if (previous?.savedAt === savedAt) routes[slug] = previous;
      const river = lookup.get(slug);
      const snapshot = river ? watchSnapshot(river) : null;
      advanceSavedRouteSnapshot(routes, slug, savedAt, snapshot);
      if (!routes[slug]) continue;
      const start = history.baseline[slug];
      baseline[slug] = start?.savedAt === savedAt ? start : routes[slug];
      if (snapshot && routes[slug].snapshot.generatedAt === snapshot.generatedAt) {
        changes[slug] = savedWatchlistDelta(baseline[slug].snapshot, snapshot);
      }
    }
    return { changes, next: { day, routes, baseline } };
  }, [history, day, fresh, saved, rivers]);

  useEffect(() => {
    if (!current || !history) return;
    const { routes, baseline } = current.next;
    if (Object.keys(routes).length === Object.keys(history.routes).length &&
        Object.keys(routes).every(slug => routes[slug] === history.routes[slug] && baseline[slug] === history.baseline[slug])) return;
    persist(current.next);
    setHistory(current.next);
  }, [current, history]);

  function markReviewed() {
    if (!current) return;
    const baseline = { ...current.next.baseline };
    for (const [slug, change] of Object.entries(current.changes)) {
      if (change) baseline[slug] = current.next.routes[slug];
    }
    const reviewed = { ...current.next, baseline };
    persist(reviewed);
    setHistory(reviewed);
  }

  return { changes: current?.changes ?? {}, markReviewed };
}
