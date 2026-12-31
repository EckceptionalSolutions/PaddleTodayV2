import AsyncStorage from '@react-native-async-storage/async-storage';
import { advanceSavedRouteSnapshot, parseSavedRouteSnapshots, savedRouteDelta, savedRouteSnapshot, type RiverSummaryApiItem, type SavedRouteSnapshots } from '@paddletoday/api-contract';
import { routeDecisionCall } from '../lib/map-decision';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SavedRiverRecord } from '../providers/saved-rivers-provider';

function watchSnapshot(item: RiverSummaryApiItem) {
  const snapshot = savedRouteSnapshot(item);
  if (snapshot && routeDecisionCall(item) === 'unavailable') snapshot.score = null;
  return snapshot;
}

const KEY = 'paddletoday:saved-route-changes:v1';

export function useSavedRouteChanges(saved: SavedRiverRecord[], rivers: RiverSummaryApiItem[], fresh: boolean) {
  const [baseline, setBaseline] = useState<SavedRouteSnapshots | null>(null);
  const nextVisit = useRef<SavedRouteSnapshots>({});
  const writes = useRef(Promise.resolve());
  useFocusEffect(useCallback(() => {
    let active = true;
    setBaseline(null);
    void writes.current.then(() => AsyncStorage.getItem(KEY)).catch(() => null).then((raw) => {
      if (!active) return;
      const previous = parseSavedRouteSnapshots(raw);
      nextVisit.current = { ...previous };
      setBaseline(previous);
    });
    return () => { active = false; setBaseline(null); };
  }, []));

  useEffect(() => {
    if (!baseline || !fresh) return;
    const lookup = new Map(rivers.map((river) => [river.river.slug, river]));
    for (const item of saved) {
      const river = lookup.get(item.slug);
      if (river) advanceSavedRouteSnapshot(nextVisit.current, item.slug, item.savedAt, watchSnapshot(river));
    }
    const routes = Object.fromEntries(saved.filter((item) => nextVisit.current[item.slug]).map((item) => [item.slug, nextVisit.current[item.slug]]));
    const raw = JSON.stringify({ version: 1, routes });
    writes.current = writes.current.then(() => AsyncStorage.setItem(KEY, raw)).catch(() => {});
  }, [baseline, fresh, saved, rivers]);

  return useMemo(() => {
    const changes: Record<string, ReturnType<typeof savedRouteDelta>> = {};
    if (baseline && fresh) {
      const tracked = new Set(saved.filter(item => baseline[item.slug]?.savedAt === item.savedAt).map(item => item.slug));
      for (const river of rivers) {
        const slug = river.river.slug;
        const previous = baseline[slug];
        if (previous && tracked.has(slug)) {
          changes[slug] = savedRouteDelta(previous.snapshot, watchSnapshot(river));
        }
      }
    }
    return changes;
  }, [baseline, fresh, rivers, saved]);
}
