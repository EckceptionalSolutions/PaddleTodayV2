import { firstPaddleReview } from '../lib/first-paddle';
import { useBoardTopInset } from '../components/board-top-inset';
import { useSearchIndex } from '../api/route-search';
import { useRouteCatalogReady } from '../lib/deferred-route-catalog';
import { exactStateName } from '../lib/state-labels';
import { prepareHomeSearch } from '../lib/home-search';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ManualLocationModal } from '../components/manual-location-modal';
import { deviceFixDescription, locationDescription, needsDeviceFix, type StoredLocation } from '../lib/location';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from '../explore/styles';
import {
  buildRoutePlannerParams, createRouteSearch,
  type MobileRouteScope,
  type ExploreCatalogResponse,
} from '@paddletoday/api-contract';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { eligibleTodayPick } from '../lib/ranking';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import { Keyboard, Pressable, View, useWindowDimensions } from 'react-native';
import { BoardText as Text } from '../components/board-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  riverDetailQueryOptions,
  riverGroupQueryOptions,
  riverQueryKeys,
  useExploreCatalogQuery,
} from '../api/queries';
import { AppLoadingState } from '../components/app-state';
import { boardPlaceholder, BoardRefreshNotice } from '../components/board-state';
import { AppButton } from '../components/app-button';
import {
  ExploreFilterSheet, DistanceSelector,
  activeFilterLabels,
  countNonDefaultFilters,
  defaultFilters,
  type ExploreFilters,
} from '../components/explore-filter-sheet';
import { useExploreSearch } from '../hooks/use-explore-search';
import { useStoredLocation } from '../hooks/use-stored-location';
import { androidBottomInset } from '../lib/safe-area';
import {
  EXPLORE_PREFERENCES_STORAGE_KEY,
  filtersForExploreIntent,
  isExploreIntentId,
} from '../lib/explore-intents';
import { trackAppEvent } from '../lib/observability';
import type { ExploreRiver } from '../lib/explore-map-model';
import { buildRouteGroupMeta, routeGroupMetaForRoute } from '../lib/route-groups';
import { parseJson } from '../lib/storage';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import {
  applyExploreFilters,
  visitExploreMatches,
  normalizeExploreFilters,
  isExplorePreferences,
} from '../explore/filters';
import { type CallRecovery, callFilterLabel } from '../explore/result-controls';
import { FullScreenExploreMap } from '../explore/map-view';

export default function ExploreScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isFocused = useIsFocused();
  const navigationPendingRef = useRef(false);
  const params = useLocalSearchParams<{ intent?: string; intentKey?: string; reset?: string; state?: string; transientIntent?: string; recommendations?: string }>();
  const insets = useSafeAreaInsets();
  const topInset = useBoardTopInset();
  const { height: windowHeight } = useWindowDimensions();
  const { location, status, requestLocation, searchLocations, selectPlanningLocation, useDeviceFix, cancelLocationRequest } = useStoredLocation();
  const [pickerQuery, setPickerQuery] = useState<string | null>(null);
  // Only offer the previous manually chosen city during this Explore session.
  const [previousCity, setPreviousCity] = useState<StoredLocation | null>(null);
  const [preview, setPreview] = useState<StoredLocation | null>(null);
  const [locateRequest, setLocateRequest] = useState(0);
  const onLocated = useCallback(() => setLocateRequest(0), []);
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  useEffect(() => {
    setPreview(null);
    if (location?.source !== 'search') setPreviousCity(null);
  }, [location]);
  const { isSaved, toggleSavedRiver } = useSavedRivers();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const preferencesChanged = useRef(false);
  const preferenceWrites = useRef(Promise.resolve());
  const preferenceWriteVersion = useRef(0);
  const [preferenceSaveError, setPreferenceSaveError] = useState(false);
  const { filters: savedFilters, query: searchQuery, setFilters: applyFilters, setQuery: updateSearchQuery, applySearch } = useExploreSearch(defaultFilters);
  const [resetDraft, setResetDraft] = useState(false);
  const [nationwide, setNationwide] = useState(false);
  // The nationwide view temporarily suspends saved area constraints. Never
  // serialize the suspension, including when the user switches Map/List.
  const filters = useMemo(() => {
    if (!nationwide && location) return savedFilters;
    return {
      ...savedFilters,
      state: nationwide ? '' : savedFilters.state,
      maxDriveMinutes: location ? savedFilters.maxDriveMinutes : undefined,
      maxTotalMinutes: location ? savedFilters.maxTotalMinutes : undefined,
      distance: 'any' as const,
      sort: !location && savedFilters.sort === 'nearest' ? 'best' as const : savedFilters.sort,
    };
  }, [savedFilters, nationwide, location]);
  const setFilters = useCallback((update: SetStateAction<ExploreFilters>) => {
    preferencesChanged.current = true;
    applyFilters(update);
  }, [applyFilters]);
  const setSearchQuery = useCallback((query: string) => {
    preferencesChanged.current = true;
    updateSearchQuery(query);
  }, [updateSearchQuery]);
  const [draftFilters, setDraftFilters] = useState<ExploreFilters>(defaultFilters);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [viewMode, updateViewMode] = useState<'map' | 'list'>('map');
  const setViewMode = useCallback((mode: 'map' | 'list') => {
    preferencesChanged.current = true;
    updateViewMode(mode);
  }, []);
  const [preferencesHydrated, setPreferencesHydrated] = useState(false);
  const appliedStoredLocationDefaultRef = useRef(false);
  const [todayFilters, setTodayFilters] = useState<ExploreFilters | null>(null);
  const appliedIntentRef = useRef<string | null>(null);
  const transientIntentFiltersRef = useRef<ExploreFilters | null>(null);
  const appliedResetRef = useRef<string | null>(null);
  const appliedStateRef = useRef<string | null>(null);
  const requestedIntent = isExploreIntentId(params.intent) ? params.intent : null;
  const requestedReset = params.reset === '1';
  const requestedState = typeof params.state === 'string' && params.state.trim() ? params.state.trim() : null;
  const locationReady = Boolean(location);
  const requestedIntentKey = requestedIntent ? `${requestedIntent}:${params.intentKey ?? 'initial'}:${locationReady ? 'location' : 'no-location'}` : null;
  const requestedResetKey = requestedReset ? `reset:${params.intentKey ?? 'initial'}` : null;
  const requestedStateKey = requestedState ? `state:${requestedState}:${params.intentKey ?? 'initial'}` : null;
  const scopeForFilters = (value: ExploreFilters, national = nationwide): MobileRouteScope => value.query.trim() || (national && !value.state && value.distance === 'any') ? {}
    : value.state ? { state: value.state }
    : location ? { latitude: location.latitude, longitude: location.longitude,
      radiusMiles: value.distance === 'any' ? 300 : Number(value.distance) }
    : {};
  const requestedScope = scopeForFilters(filters);
  // Narrow an already loaded map immediately. Keep the server request small
  // when the selected range is the first one opened on this device.
  let discoveryScope = requestedScope;
  if (requestedScope.radiusMiles !== undefined) {
    let smallest = Infinity;
    for (const [, response] of queryClient.getQueriesData<ExploreCatalogResponse>({ queryKey: riverQueryKeys.explore })) {
      const area = response?.scope;
      if (area?.kind !== 'nearby' || area.latitude !== requestedScope.latitude || area.longitude !== requestedScope.longitude) continue;
      if (area.radiusMiles !== undefined && area.radiusMiles >= requestedScope.radiusMiles && area.radiusMiles < smallest) {
        smallest = area.radiusMiles;
        discoveryScope = { ...requestedScope, radiusMiles: smallest };
      }
    }
  }
  const navigationFiltersApplied = requestedIntent ? appliedIntentRef.current === requestedIntentKey
    : requestedReset ? appliedResetRef.current === requestedResetKey
    : requestedState ? appliedStateRef.current === requestedStateKey : true;
  const summaryQuery = useExploreCatalogQuery(isFocused && status !== 'loading' && preferencesHydrated && navigationFiltersApplied, discoveryScope);
  const draftScope = scopeForFilters(draftFilters, nationwide && !resetDraft);
  const draftMatchesLoadedScope = draftScope.radiusMiles !== undefined && discoveryScope.radiusMiles !== undefined
    ? draftScope.radiusMiles <= discoveryScope.radiusMiles
    : JSON.stringify(draftScope) === JSON.stringify(discoveryScope);

  // Limit a Today handoff to eligible picks until the user changes the filters.
  const fromToday = requestedIntent === 'clean-now' && params.recommendations && savedFilters === todayFilters;
  const rivers = useMemo(() => {
    const rows = summaryQuery.data?.rivers ?? [];
    return fromToday && !filters.query.trim() && !filtersOpen
      ? rows.filter(row => eligibleTodayPick(row, params.recommendations === 'cold')) : rows;
  }, [summaryQuery.data?.rivers, fromToday, filters.query, params.recommendations, filtersOpen]);
  // A river group can include reaches outside the time budget. Open the qualifying reach directly.
  const routeCounts = useMemo(() => filters.query.trim() || filters.firstPaddle || filters.maxDriveMinutes || filters.maxTotalMinutes ? new Map<string, number>() : summaryQuery.data?.groupCounts
    ? new Map(Object.entries(summaryQuery.data.groupCounts)) : buildRouteGroupMeta(rivers), [rivers, summaryQuery.data?.groupCounts, filters.query, filters.firstPaddle, filters.maxDriveMinutes, filters.maxTotalMinutes]);
  const states = useMemo(
    () => summaryQuery.data?.states ?? [...new Set(rivers.map((river) => river.river.state))].sort(),
    [rivers, summaryQuery.data?.states]
  );
  // Pull aliases only for an applied search. Local catalog fields and
  // landings still work offline or if the search service is unavailable.
  const query = filters.query.trim();
  const searching = isFocused && Boolean(query);
  const indexReady = useRouteCatalogReady(searching, 'search');
  const searchIndex = useSearchIndex(searching, indexReady);
  const indexedMatches = useMemo(() => {
    if (!query || !searchIndex.data) return undefined;
    const matches = new Set<string>();
    const search = createRouteSearch(query);
    for (const row of prepareHomeSearch(searchIndex.data.entries)) {
      if (search.matches(row.text, row.entry.state, row.entry.reach)) matches.add(row.entry.slug);
    }
    return matches;
  }, [query, searchIndex.data]);
  const results = useMemo(
    () => applyExploreFilters(rivers, filters, location, indexedMatches),
    [rivers, filters, location, indexedMatches]
  );
  const forLater = useMemo(() => !filters.firstPaddle || results.length ? [] :
    applyExploreFilters(rivers, { ...filters, firstPaddle: false, status: 'any' }, location, indexedMatches)
      .filter(route => !route.selectedSegment && firstPaddleReview(route)).slice(0, 3),
  [rivers, filters, location, results.length, indexedMatches]);
  const otherCallCount = useMemo(() => results.length || filters.status === 'any' ? 0
    : visitExploreMatches(rivers, { ...filters, firstPaddle: false, status: 'any' }, location, undefined, indexedMatches),
  [rivers, filters, location, results.length, indexedMatches]);
  const callRecovery: CallRecovery | null = otherCallCount ? {
    forLater, onReview: openExploreRoute, count: otherCallCount, label: callFilterLabel(filters.status),
    onShowAll: () => setFilters(current => ({ ...current, firstPaddle: false, status: 'any' })) } : null;
  const draftMatchCount = useMemo(() => {
    if (!filtersOpen || !draftMatchesLoadedScope || summaryQuery.isPending) return null;
    if (draftFilters === filters) return results.length;
    return visitExploreMatches(rivers, draftFilters, location, undefined, draftFilters.query === filters.query ? indexedMatches : undefined);
  }, [rivers, draftFilters, filters, location, filtersOpen, summaryQuery.isPending, draftMatchesLoadedScope, results.length, indexedMatches]);
  const selectedRiver = selectedSlug ? results.find((river) => river.river.slug === selectedSlug) ?? null : null;
  const bottomContentInset = androidBottomInset(insets.bottom);

  useFocusEffect(useCallback(() => {
    navigationPendingRef.current = false;
  }, []));

  // Warm only a settled selection, never every marker in the viewport. The
  // detail screen shares this query key and joins an in-flight request.
  useEffect(() => {
    if (!selectedSlug || !isFocused || viewMode !== 'map') return;
    const timeout = setTimeout(() => {
      void queryClient.prefetchQuery(riverDetailQueryOptions(selectedSlug));
    }, 200);
    return () => clearTimeout(timeout);
  }, [isFocused, queryClient, selectedSlug, viewMode]);

  useEffect(() => {
    let active = true;
    void hydrateExplorePreferences(() => active);
    return () => { active = false; preferenceWriteVersion.current++; };
  }, []);

  useEffect(() => {
    if (!filtersOpen) {
      return;
    }

    setResetDraft(false);
    setDraftFilters(filters);
  }, [filters, filtersOpen]);

  useEffect(() => {
    if (!preferencesHydrated || requestedIntent || requestedReset || !location || appliedStoredLocationDefaultRef.current) {
      return;
    }

    appliedStoredLocationDefaultRef.current = true;
    applyFilters((current) => {
      if (current.sort !== defaultFilters.sort || countNonDefaultFilters(current) > 0) {
        return current;
      }

      return {
        ...current,
        sort: 'nearest',
        state: current.state,
      };
    });
  }, [location, preferencesHydrated, requestedIntent, requestedReset]);

  useEffect(() => {
    if (!preferencesHydrated || !requestedResetKey || appliedResetRef.current === requestedResetKey) {
      return;
    }

    setNationwide(false);
    appliedResetRef.current = requestedResetKey;
    setSelectedSlug(null);
    setFilters(defaultFilters);
    setDraftFilters(defaultFilters);
  }, [preferencesHydrated, requestedResetKey]);

  useEffect(() => {
    if (!preferencesHydrated || !requestedIntent || !requestedIntentKey || appliedIntentRef.current === requestedIntentKey) {
      return;
    }

    const intentFilters = filtersForExploreIntent(requestedIntent, { locationReady });
    setNationwide(false);
    appliedIntentRef.current = requestedIntentKey;
    if (params.transientIntent === '1') {
      transientIntentFiltersRef.current = intentFilters;
    }
    setSelectedSlug(null);
    if (requestedIntent === 'first-paddle') setViewMode('list');
    if (requestedIntent === 'time-budget') {
      setViewMode('list');
      setFiltersOpen(true);
    }
    setTodayFilters(requestedIntent === 'clean-now' ? intentFilters : null);
    setFilters(intentFilters);
    setDraftFilters(intentFilters);
  }, [locationReady, params.transientIntent, preferencesHydrated, requestedIntent, requestedIntentKey]);

  useEffect(() => {
    if (!preferencesHydrated || requestedIntent || requestedReset || !requestedState || !requestedStateKey || appliedStateRef.current === requestedStateKey) {
      return;
    }

    setNationwide(false);
    appliedStateRef.current = requestedStateKey;
    setViewMode('list');
    const stateFilters = {
      ...defaultFilters,
      state: requestedState, status: 'any' as const, distance: 'any' as const,
    };
    setSelectedSlug(null);
    setFilters(stateFilters);
    setDraftFilters(stateFilters);
  }, [preferencesHydrated, requestedIntent, requestedReset, requestedState, requestedStateKey]);

  useEffect(() => {
    if (!preferencesHydrated) {
      return;
    }

    if (transientIntentFiltersRef.current) {
      if (savedFilters === transientIntentFiltersRef.current) {
        transientIntentFiltersRef.current = null;
      }
      return;
    }

    if (!preferencesChanged.current) return;
    savePreferences();
  }, [savedFilters, preferencesHydrated, viewMode]);

  function savePreferences() {
    const serialized = JSON.stringify({ filters: savedFilters, viewMode });
    const version = ++preferenceWriteVersion.current;
    setPreferenceSaveError(false);
    preferenceWrites.current = preferenceWrites.current.then(async () => {
      try { await AsyncStorage.setItem(EXPLORE_PREFERENCES_STORAGE_KEY, serialized); }
      catch { if (version === preferenceWriteVersion.current) setPreferenceSaveError(true); }
    });
  }

  useEffect(() => {
    if (results.length === 0) {
      setSelectedSlug(null);
      return;
    }

    if (selectedSlug && !results.some((river) => river.river.slug === selectedSlug)) {
      setSelectedSlug(null);
    }
  }, [results, selectedSlug]);

  if (status === 'loading') return <AppLoadingState title="Loading explore map" body="Loading routes and filters." />;
  const stateMatch = exactStateName(searchQuery);
  const loadingRoutes = summaryQuery.isPending && summaryQuery.fetchStatus !== 'paused';
  if (!loadingRoutes && ((preferencesHydrated && navigationFiltersApplied) || summaryQuery.isError)) {
    const placeholder = boardPlaceholder(summaryQuery, 'Loading explore map', 'Loading routes and filters.', 'Explore did not load');
    if (placeholder) return placeholder;
  }

  async function locate() {
    const pinned = location && location.source !== 'device';
    const result = await requestLocation(pinned ? 'preview' : 'use');
    if (!result.location) return;
    setSelectedSlug(null);
    if (pinned) setPreview(result.location);
    setLocateRequest(n => n + 1);
  }

  const requesting = status === 'requesting';
  const origin = location ? locationDescription(location, status) : 'Choose city';
  const locateLabel = requesting ? 'Finding location' : status === 'denied' ? 'Location off · Retry'
    : status === 'error' ? 'Location unavailable · Retry' : 'Locate me';
  const compactLocator = locateLabel === 'Locate me';
  const staleFix = needsDeviceFix(location) || status === 'denied' || status === 'error';
  const city = location?.label.split(',')[0] || origin;
  const area = nationwide ? 'Nationwide' : filters.state || city;
  const range = filters.distance === 'any' ? null : `Within ${filters.distance} mi`;
  const browsingState = pickerQuery === '' && filters.state ? filters.state : undefined;
  const locationControl = (summary?: string) => (
    <View style={styles.locationRow} pointerEvents="box-none">
      <Pressable style={[styles.originButton, viewMode === 'map' && styles.floating]} accessibilityRole="button"
        accessibilityLabel={`Change planning location, ${origin}`}
        accessibilityHint={[area !== city && area, range, summary, filters.state && 'Choose the starting city for drive estimates'].filter(Boolean).join(', ') || undefined} onPress={() => setPickerQuery('')}>
        <MaterialCommunityIcons name="map-marker-outline" color={colors.accent} size={17} />
        <View style={styles.originCopy}>
          <View style={styles.originLine}>
            <View style={styles.areaCopy}>
              <Text numberOfLines={2} style={styles.fullMapLocationText}>{area}</Text>
              {range ? <Text style={styles.range}>{range}{filters.state ? ' of ' + city : ''}</Text>
                : filters.state ? <Text style={styles.range}>{location ? 'Drive from ' + city : 'Set starting city'}</Text>
                : location && nationwide ? <Text style={styles.range}>Drive from {city}</Text> : null}
            </View>
            {summary && <Text style={styles.count} accessibilityLiveRegion="polite">{summary}</Text>}
          </View>
          {location?.source === 'device' && (staleFix || location.approximate) &&
            <Text style={styles.fixTime}>{staleFix ? deviceFixDescription(location, status) : 'Approximate'}</Text>}
        </View>
        <MaterialCommunityIcons name={filters.state ? 'pencil-outline' : 'chevron-down'} color={colors.accent} size={17} accessible={false} />
      </Pressable>
      {viewMode === 'map' && <Pressable style={[styles.locateButton, styles.floating]} disabled={requesting} onPress={() => void locate()}
        accessibilityRole="button" accessibilityState={{ disabled: requesting, busy: requesting }} aria-busy={requesting}
        accessibilityLabel={locateLabel}>
        <MaterialCommunityIcons name="crosshairs-gps" color={colors.accent} size={20} />
        {!compactLocator && <Text style={styles.fullMapLocationText}>{locateLabel}</Text>}
      </Pressable>}
    </View>
  );

  const areaLabel = requestedScope.radiusMiles !== undefined ? `Within ${requestedScope.radiusMiles} mi · Search nationwide`
    : nationwide ? (savedFilters.state ? 'Restore area' : 'Show nearby routes')
    : filters.state || (location && filters.distance !== 'any') ? 'Search nationwide' : null;
  const areaOptions = pickerQuery === '' && (location || areaLabel) ? (
    <View style={{ gap: 8 }}>
      {previousCity && location?.source === 'search' && previousCity.label !== location.label && (
        <AppButton label={'Back to ' + previousCity.label} variant="secondary" icon="undo"
          hint="Restore your previous planning city and show routes near it."
          onPress={() => {
            if (!selectPlanningLocation(previousCity)) return;
            setPreviousCity(null);
            setNationwide(false);
            setSelectedSlug(null);
            setFilters(current => ({ ...current, state: '', query: '', distance: '100', sort: 'nearest' }));
            setLocateRequest(1);
            setPickerQuery(null);
          }} />
      )}
      {location && !nationwide && (
        <>
          <Text style={styles.areaText}>Distance from {city} (mi)</Text>
          <DistanceSelector value={filters.distance} onChange={distance => {
            setFilters(current => ({ ...current, distance }));
            setSelectedSlug(null);
            setPickerQuery(null);
          }} />
        </>
      )}
      {areaLabel && <AppButton variant="secondary" accessibilityLabel={areaLabel}
        label={nationwide ? (savedFilters.state ? 'Restore area' : 'Show nearby routes') : 'Search nationwide'}
        onPress={() => {
          setNationwide(!nationwide);
          setSelectedSlug(null);
          setPickerQuery(null);
        }} />}
    </View>
  ) : null;

  const filterModal = (
    <ExploreFilterSheet
      visible={filtersOpen}
      matchCount={draftMatchCount}
      filters={draftFilters}
      states={states}
      locationReady={Boolean(location)}
      onDismiss={() => setFiltersOpen(false)}
      onApply={() => {
        const changedArea = resetDraft || draftFilters.state !== filters.state || draftFilters.distance !== filters.distance;
        if (changedArea) setNationwide(false);
        setFilters(!changedArea && nationwide
          ? { ...draftFilters, state: savedFilters.state, distance: savedFilters.distance }
          : draftFilters);
        setFiltersOpen(false);
        trackAppEvent('explore_filter_applied', {
          paddle_length: draftFilters.paddleLength,
          paddle_time: draftFilters.paddleTime,
          active_filter_count: activeFilterLabels(draftFilters, locationReady).length,
        });
      }}
      onChange={setDraftFilters}
      onReset={() => {
        setResetDraft(true);
        setDraftFilters({ ...defaultFilters, status: 'any', sort: location ? 'nearest' : 'best' });
      }}
    />
  );

  return (
    <>
      <FullScreenExploreMap
        loadingRoutes={loadingRoutes}
        preferenceNotice={<>
          {preferenceSaveError ? <AppButton label="Filters not saved · Retry" accessibilityLabel="Retry saving Explore filters"
            hint="Your filters are applied, but could not be saved on this device." variant="secondary" onPress={savePreferences} /> : null}
        </>}
        callRecovery={callRecovery}
        filters={filters}
        nationwide={nationwide}
        searchQuery={searchQuery}
        onSearchSubmit={applySearch}
        searchArea={stateMatch ? (
          <AppButton label={'Browse ' + stateMatch + ' routes'} icon="map-marker-outline"
            onPress={() => {
              Keyboard.dismiss();
              setSelectedSlug(null);
              setNationwide(false);
              setFilters({ ...defaultFilters, state: stateMatch, status: 'any' });
            }} />
        ) : searchQuery.trim().length >= 2 ? (
          <AppButton label={`Search around “${searchQuery.trim().slice(0, 40)}”`} icon="map-marker-outline"
            variant="secondary" onPress={() => setPickerQuery(searchQuery.trim())} />
        ) : null}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        mapHeight={windowHeight}
        results={results}
        selectedRiver={selectedRiver}
        selectedSlug={selectedSlug}
        locationControl={locationControl}
        locateRequest={locateRequest}
        onLocated={onLocated}
        previewControl={preview ? <View style={styles.locationRow}>
          <AppButton label="Plan from here" onPress={() => { useDeviceFix(preview); setPreview(null); setLocateRequest(1); }} />
          <AppButton label="Back to city" variant="secondary" onPress={() => { setPreview(null); setLocateRequest(1); }} />
        </View> : null}
        bottomInset={bottomContentInset}
        topInset={topInset}
        userLocation={preview ?? location}
        routeCounts={routeCounts}
        refreshNotice={<BoardRefreshNotice query={summaryQuery} compact={Boolean(selectedRiver && viewMode === 'map')} />}
        onFilterPress={() => { preferencesChanged.current = true; applySearch(); setFiltersOpen(true); }}
        onOpenRiverRoutes={openExploreRiverRoutes}
        onOpenRoute={openExploreRoute}
        onPrepareRoute={prepareExploreRoute}
        onSearchChange={query => {
          if (!query) Keyboard.dismiss();
          setSearchQuery(query);
        }}
        onSelectSlug={setSelectedSlug}
        isSaved={isSaved}
        onToggleSaved={(river) =>
          void toggleSavedRiver({
            slug: river.river.slug,
            riverId: river.river.riverId,
            name: river.river.name,
            reach: river.river.reach,
          })
        }
      />

      {filterModal}
      {pickerQuery !== null && <ManualLocationModal visible areaOptions={areaOptions} initialQuery={pickerQuery}
        browsingState={browsingState}
        subtitle={browsingState ? `Enter a city or ZIP to sort ${browsingState} routes by distance. Your choice also updates Today and Weekend. Alerts stay unchanged.` : undefined} onSearch={searchLocations}
        onDeviceSelected={() => { setSelectedSlug(null); setLocateRequest(1); }}
        onSelect={city => {
          const selected = selectPlanningLocation(city);
          if (selected) {
            setSelectedSlug(null);
            setNationwide(false);
            if (browsingState) {
              if (location?.source === 'search' && location.label !== city.label) setPreviousCity(location);
              setFilters(current => ({ ...current, query: '', sort: 'nearest' }));
            } else if (pickerQuery) setFilters(current => ({ ...current, query: '', state: '' }));
            setLocateRequest(1);
          }
          return selected;
        }}
        onDismiss={() => { cancelLocationRequest(); setPickerQuery(null); }} />}
    </>
  );

  async function hydrateExplorePreferences(isActive: () => boolean) {
    try {
      const raw = await AsyncStorage.getItem(EXPLORE_PREFERENCES_STORAGE_KEY);
      const parsed = parseJson(raw);
      if (!isActive()) return;
      if (isExplorePreferences(parsed) && !preferencesChanged.current && !requestedIntent && !requestedReset && !requestedState) {
        applyFilters(normalizeExploreFilters(parsed.filters));
        updateViewMode(parsed.viewMode ?? 'map');
      }
    } catch {
      // Leave the default Explore setup if local preferences are unavailable.
    } finally {
      if (isActive()) setPreferencesHydrated(true);
    }
  }

  function openExploreRiverRoutes(route: ExploreRiver) {
    if (route.selectedSegment) {
      openExploreRoute(route);
      return;
    }

    const routeCount = routeGroupMetaForRoute(route, routeCounts).routeCount;
    if (route.river.riverId && routeCount > 1) {
      if (navigationPendingRef.current) return;
      navigationPendingRef.current = true;
      router.push({ pathname: '/river-hub/[riverId]', params: { riverId: route.river.riverId, reach: route.river.slug } });
    }
  }

  function openExploreRoute(route: ExploreRiver) {
    if (navigationPendingRef.current) return;
    navigationPendingRef.current = true;
    if (route.selectedSegment) {
      trackAppEvent('route_planner_opened_from_filter', {
        slug: route.river.slug,
        river_id: route.river.riverId,
        put_in_id: route.selectedSegment.putIn.id,
        take_out_id: route.selectedSegment.takeOut.id,
        segment_distance_miles: route.selectedSegment.distanceMiles,
        source: 'explore_card',
      });
    }

    router.push({
      pathname: '/river/[slug]',
      params: {
        slug: route.river.slug,
        ...buildRoutePlannerParams(route.selectedSegment),
      },
    });
  }

  function prepareExploreRoute(route: ExploreRiver) {
    const grouped = !route.selectedSegment && route.river.riverId && routeGroupMetaForRoute(route, routeCounts).routeCount > 1;
    if (grouped) {
      void queryClient.prefetchQuery(riverGroupQueryOptions(route.river.riverId!));
    } else {
      void queryClient.prefetchQuery(riverDetailQueryOptions(route.river.slug));
    }
  }
}
