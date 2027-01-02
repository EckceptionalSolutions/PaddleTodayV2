import { BoardTopInset } from '../components/board-top-inset';
import { apiClient } from '../api/client';
import { rememberPhoneAlert, stopPhoneAlert } from '../lib/phone-alert-management';
import { unavailableCopy } from '../lib/saved-display';
import { savedTabSummarySlugs } from '../lib/saved-summary-scope';
import { MotionReveal } from '../components/motion-reveal';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useComparisonActions, type ComparisonActions } from '../components/comparison-choice';
import { RouteComparisonSheet } from '../components/route-comparison-sheet';
import { ROUTE_COMPARISON_LIMIT, toggleRouteComparison } from '../lib/route-comparison';
import { useStoredLocation } from '../hooks/use-stored-location';
import { AppButton } from '../components/app-button';
import { AlertPreferencesNotice } from '../components/alert-preferences-notice';
import { boardGreen, BoardHeader, boardInk } from '../components/board-design';
import { SavedRouteNotesEditor } from '../components/saved-route-notes';
import { AccountBackupInvitation } from '../components/account-backup-invitation';
import { SavedTripDrafts } from '../components/saved-trip-drafts';
import { SavedOfflineTrips } from '../components/offline-trip-actions';
import { RecentRoutes } from '../components/recent-routes';
import type { SavedRiverRecord } from '../providers/saved-rivers-provider';
import { useSavedRouteChanges } from '../hooks/use-saved-route-changes';
import {
  createRouteSearch, routeSearchText,
  type UnlistedRoute,
  type RiverAlertThreshold,
  type RiverSummaryApiItem,
} from '@paddletoday/api-contract';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions, Keyboard, KeyboardAvoidingView, Platform, TextInput, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCreateRiverAlertMutation, useRiverSummaryQuery } from '../api/queries';
import { AppLoadingState, AppRefreshNotice } from '../components/app-state';
import { BoardText } from '../components/board-text';
import { SavedCallFilters, SavedWatchRow, SavedOptions, type SavedCall } from '../components/saved-watchlist';
import { SectionCard } from '../components/section-card';
import { alertMutationMessage, alertThresholdLabel } from '../lib/alerts';
import { routeDecisionPresentation } from '../lib/map-decision';
import { registerForRiverAlertPushNotifications } from '../lib/native-notifications';
import { androidBottomInset } from '../lib/safe-area';
import { tabKeyboardProps } from '../lib/selection-keyboard';
import { useAlertPreferences, type SavedRouteAlertRecord } from '../providers/alert-preferences-provider';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

type SavedTab = 'routes' | 'trips' | 'alerts';
interface SavedComparisonSelection { actions: ComparisonActions; slugs: string[]; toggle: (slug: string) => void }
let comparisonSessionMode = false;
let comparisonSessionSlugs: string[] = [];
let savedTabSession: SavedTab = 'routes';
const COMPARISON_SESSION_KEY = 'paddletoday:mobile-comparison:v1';
function readComparisonSession() {
  try {
    const raw = globalThis.localStorage?.getItem(COMPARISON_SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed.mode === 'boolean' && Array.isArray(parsed.slugs) && parsed.slugs.every((slug: unknown) => typeof slug === 'string')
      ? { mode: parsed.mode, slugs: parsed.slugs as string[] } : { mode: comparisonSessionMode, slugs: comparisonSessionSlugs };
  } catch { return { mode: comparisonSessionMode, slugs: comparisonSessionSlugs }; }
}
function writeComparisonSession(mode: boolean, slugs: string[]) {
  comparisonSessionMode = mode; comparisonSessionSlugs = slugs;
  try { globalThis.localStorage?.setItem(COMPARISON_SESSION_KEY, JSON.stringify({ mode, slugs })); } catch { /* Storage is optional. */ }
}

function savedRouteParams(slug: string, landings?: SavedRiverRecord['landings']) {
  return landings ? { slug, putin: landings.putin, takeout: landings.takeout } : { slug };
}

export default function SavedScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / Math.max(1, fontScale) < 305;
  const router = useRouter();
  const { location } = useStoredLocation();
  const [comparisonModeState, setComparisonModeState] = useState(() => readComparisonSession().mode);
  const [comparedSlugsState, setComparedSlugsState] = useState<string[]>(() => readComparisonSession().slugs);
  const setComparisonMode = (next: boolean) => { writeComparisonSession(next, comparedSlugsState); setComparisonModeState(next); };
  const setComparedSlugs = (next: string[] | ((current: string[]) => string[])) => {
    setComparedSlugsState(current => { const value = typeof next === 'function' ? next(current) : next; writeComparisonSession(comparisonModeState, value); return value; });
  };
  const comparisonMode = comparisonModeState;
  const comparedSlugs = comparedSlugsState;
  const [comparisonVisible, setComparisonVisible] = useState(false);
  const [comparisonBarHeight, setComparisonBarHeight] = useState(130);
  const compareStart = useRef<View>(null);
  const routeSelectionRef = useRef<View>(null);
  const searchInput = useRef<TextInput>(null);
  const searchToggle = useRef<View>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [savedSearch, setSavedSearch] = useState('');
  const [callFilter, setCallFilter] = useState<SavedCall | null>(null);
  const [menuSlug, setMenuSlug] = useState<string | null>(null);
  const params = useLocalSearchParams<{ tab?: string | string[] }>();
  const requestedTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const insets = useSafeAreaInsets();
  const bottomContentInset = androidBottomInset(insets.bottom);
  const isFocused = useIsFocused();
  const createAlertMutation = useCreateRiverAlertMutation();
  const { savedRivers, isHydrated, hasLoadError, isSaved } = useSavedRivers();
  const { recordRouteAlert, removeRouteAlert, alertsBySlug, isHydrated: alertsHydrated, loadError: alertsLoadError } = useAlertPreferences();
  const [activeTab, setActiveTabState] = useState<SavedTab>(() => requestedTab === 'offline' || requestedTab === 'trips' ? 'trips'
    : requestedTab === 'routes' || requestedTab === 'alerts' ? requestedTab : savedTabSession);
  const setActiveTab = (tab: SavedTab) => { savedTabSession = tab; setActiveTabState(tab); };
  useEffect(() => {
    if (requestedTab === 'offline') setActiveTab('trips');
    else if (requestedTab === 'alerts' || requestedTab === 'routes' || requestedTab === 'trips') setActiveTab(requestedTab);
  }, [requestedTab]);
  const savedSlugs = useMemo(() => savedRivers.map(route => route.slug), [savedRivers]);
  const records = useMemo(() => new Map(savedRivers.map(record => [record.slug, record])), [savedRivers]);
  const menuRoute = menuSlug ? records.get(menuSlug) : undefined;
  function openBySlug(slug: string, landings?: SavedRiverRecord['landings']) {
    const missing = unlisted.get(slug);
    if (missing?.riverId) router.push({ pathname: '/river-hub/[riverId]', params: { riverId: missing.riverId } });
    else if (missing) router.push('/explore');
    else router.push({ pathname: '/river/[slug]', params: savedRouteParams(slug, landings) });
  }
  function openSaved(record: SavedRiverRecord) {
    setMenuSlug(null);
    openBySlug(record.slug, record.landings);
  }
  const conditionSlugs = useMemo(() => [...new Set([...savedSlugs, ...alertsBySlug.keys()])], [savedSlugs, alertsBySlug]);
  const requestedSlugs = savedTabSummarySlugs(activeTab, savedSlugs, conditionSlugs);
  const summaryQuery = useRiverSummaryQuery(
    isFocused && isHydrated && alertsHydrated && Boolean(requestedSlugs?.length),
    { slugs: requestedSlugs ?? savedSlugs },
    activeTab === 'routes' && conditionSlugs.length > savedSlugs.length ? conditionSlugs : undefined,
  );
  // Reserve the native spinner for a deliberate pull. Automatic refresh and
  // initial hydration already have inline states and must not cover row titles.
  const [pulling, setPulling] = useState(false);
  async function refreshSaved() {
    setPulling(true);
    try { await summaryQuery.refetch({ cancelRefetch: false }); }
    finally { setPulling(false); }
  }
  const [statusSlug, setStatusSlug] = useState('');
  const [alertStatus, setAlertStatus] = useState('');
  const [pendingAlertKey, setPendingAlertKey] = useState<string | null>(null);
  const alertSubmissionInFlight = useRef(false);
  const [notesRiver, setNotesRiver] = useState<SavedRiverRecord | null>(null);

  const rivers = useMemo(() => summaryQuery.data?.rivers ?? [], [summaryQuery.data?.rivers]);
  const riverLookup = useMemo(() => new Map(rivers.map(river => [river.river.slug, river])), [rivers]);
  const unlisted = useMemo(() => new Map(summaryQuery.data?.unlistedRoutes?.map(route => [route.slug, route])), [summaryQuery.data?.unlistedRoutes]);
  const savedSummaries = useMemo(() => savedRivers
    .map((savedRiver) => riverLookup.get(savedRiver.slug))
    .filter((river): river is NonNullable<typeof river> => Boolean(river)), [savedRivers, riverLookup]);
  const { changes, markReviewed } = useSavedRouteChanges(savedRivers, rivers, activeTab === 'routes' && isHydrated && !hasLoadError &&
    summaryQuery.isSuccess && !summaryQuery.isFetching && summaryQuery.data?.snapshotStatus !== 'stale');
  const savedGroups = useMemo(() => groupSavedRoutes(savedSummaries), [savedSummaries]);
  const searchIndex = useMemo(() => savedRivers.map(record => {
    const details = riverLookup.get(record.slug)?.river;
    const text = routeSearchText([record.name, record.reach, record.notes, details?.state,
      details?.region].filter(Boolean).join(' '));
    return { record, text, state: details?.state };
  }), [savedRivers, riverLookup]);
  const search = useMemo(() => createRouteSearch(savedSearch), [savedSearch]);
  const filtering = activeTab === 'routes' && Boolean(search.normalized);
  const visibleSavedRivers = useMemo(() => !filtering ? savedRivers : searchIndex
    .filter(({ text, state, record }) => search.matches(text, state, record.reach))
    .map(({ record }) => record), [filtering, savedRivers, searchIndex, search]);
  const visibleGroups = useMemo(() => {
    if (!filtering) return savedGroups;
    return groupSavedRoutes(visibleSavedRivers.flatMap(record => riverLookup.get(record.slug) ?? []));
  }, [filtering, savedGroups, visibleSavedRivers, riverLookup]);

  useEffect(() => {
    if (!summaryQuery.isSuccess || !isHydrated || hasLoadError) return;
    setComparedSlugs(current => {
      const next = current.filter(slug => isSaved(slug) && riverLookup.has(slug));
      return next.length === current.length ? current : next;
    });
  }, [isSaved, riverLookup, summaryQuery.isSuccess, isHydrated, hasLoadError]);
  const comparedRoutes = comparedSlugs.flatMap(slug => riverLookup.has(slug) ? [riverLookup.get(slug)!] : []);
  const comparisonActions = useComparisonActions(<View style={styles.comparisonActions}>
    <Text accessibilityLiveRegion="polite" style={styles.selectionCount}>{comparedRoutes.length} of {ROUTE_COMPARISON_LIMIT} selected</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Cancel comparison" style={styles.textAction} onPress={cancelComparison}>
      <Text style={styles.compareStartText}>Cancel</Text>
    </Pressable>
    <AppButton label="Compare →" accessibilityLabel={`Compare ${comparedRoutes.length} selected saved ${comparedRoutes.length === 1 ? 'route' : 'routes'}`}
      disabled={comparedRoutes.length < 2} onPress={() => { Keyboard.dismiss(); setComparisonVisible(true); }} />
  </View>);
  const compareSelection: SavedComparisonSelection | undefined = comparisonMode ? {
    actions: comparisonActions,
    slugs: comparedSlugs,
    toggle: slug => { Keyboard.dismiss(); setComparedSlugs(current => toggleRouteComparison(current, slug, savedSummaries.map(route => route.river.slug))); },
  } : undefined;
  useEffect(() => {
    if (isHydrated && !hasLoadError && savedRivers.length < 2 && comparisonMode) cancelComparison();
  }, [isHydrated, hasLoadError, savedRivers.length, comparisonMode]);
  const showComparisonBar = comparisonMode && activeTab === 'routes';
  function cancelComparison() {
    writeComparisonSession(false, []);
    setComparisonModeState(false);
    setComparedSlugsState([]);
    setComparisonVisible(false);
    requestAnimationFrame(() => compareStart.current?.focus());
  }


  async function submitSavedRouteAlert(river: RiverSummaryApiItem, threshold: RiverAlertThreshold) {
    if (alertSubmissionInFlight.current) return;
    alertSubmissionInFlight.current = true;
    const key = `${river.river.slug}:${threshold}`;
    setPendingAlertKey(key);
    setStatusSlug(river.river.slug);
    setAlertStatus(`Saving ${alertThresholdLabel(threshold)} alert for ${river.river.name}...`);
    try {
      const registration = await registerForRiverAlertPushNotifications();
      if (!registration.ok || !registration.expoPushToken) {
        setAlertStatus(registration.message);
        return;
      }

      const response = await createAlertMutation.mutateAsync({
        riverSlug: river.river.slug,
        threshold,
        deliveryMethod: 'push',
        expoPushToken: registration.expoPushToken,
      });
      if (response.alert?.managementToken) {
        await rememberPhoneAlert({ ...response.alert, alertId: response.alert.id });
      }
      await recordRouteAlert({ riverSlug: river.river.slug, threshold, deliveryMethod: 'push' });
      setAlertStatus(alertMutationMessage(response, threshold, 'push'));
    } catch (error) {
      setAlertStatus(
        error instanceof PaddleTodayApiError && error.message
          ? error.message
          : `Could not save the ${alertThresholdLabel(threshold)} alert right now.`
      );
    } finally {
      alertSubmissionInFlight.current = false;
      setPendingAlertKey(null);
    }
  }

  async function turnOffAlert(alert: SavedRouteAlertRecord) {
    if (alertSubmissionInFlight.current) return;
    alertSubmissionInFlight.current = true;
    const { riverSlug, threshold } = alert;
    const label = alertThresholdLabel(threshold);
    setPendingAlertKey(riverSlug + ':' + threshold);
    setStatusSlug(riverSlug);
    setAlertStatus('Turning off ' + label + '…');
    try {
      const stopped = Platform.OS !== 'web' && await stopPhoneAlert(riverSlug, threshold, input => apiClient.unsubscribeRiverAlert(input));
      if (!stopped) {
        setAlertStatus(Platform.OS === 'web' ? 'Use the phone that received this alert to turn it off.'
          : 'Open the next ' + label + ' notification on this phone to enable removal, then return here.');
        return;
      }
      await removeRouteAlert(alert);
      setAlertStatus(label + ' phone alert turned off.');
    } catch (error) {
      setAlertStatus(error instanceof PaddleTodayApiError && error.status === 401
        ? 'Open the latest notification on this phone to manage this alert.'
        : 'Could not confirm the change. Your saved choice is still here. Try again.');
    } finally {
      alertSubmissionInFlight.current = false;
      setPendingAlertKey(null);
    }
  }

  if (!isHydrated) {
    return (
      <AppLoadingState title="Loading saved routes" />
    );
  }

  const missing = visibleSavedRivers.filter(record => !riverLookup.has(record.slug));
  const counts = {
    paddle: visibleGroups.paddle.length, watch: visibleGroups.watch.length,
    skip: visibleGroups.skip.length, unavailable: visibleGroups.unavailable.length + missing.length,
  };
  const active = !comparisonMode && callFilter && counts[callFilter] ? callFilter : null;
  const ordered = active ? visibleGroups[active] : [
    ...visibleGroups.paddle, ...visibleGroups.watch, ...visibleGroups.skip, ...visibleGroups.unavailable,
  ];
  const matches = ordered.map(item => records.get(item.river.slug)!);
  if (!active || active === 'unavailable') matches.push(...missing);
  const groupChanges = !active && !filtering && !comparisonMode;
  const updated = groupChanges ? matches.filter(record => changes[record.slug]) : [];
  const routeSections = updated.length ? [
    { key: 'changes', title: 'Changes today', data: updated },
    { key: 'rest', title: 'Other saved routes', data: matches.filter(record => !changes[record.slug]) },
  ].filter(section => section.data.length) : [{ key: 'all', title: '', data: matches }];

  const currentCalls = savedGroups.paddle.length + savedGroups.watch.length + savedGroups.skip.length;
  const preferencesReady = alertsHydrated && !alertsLoadError;
  const alertGroups = [
    { title: 'Recorded alerts', slugs: [...alertsBySlug.keys()], recorded: true },
    { title: preferencesReady && alertsBySlug.size ? 'Other saved routes' : 'Saved routes', slugs: savedSlugs.filter(slug => !alertsBySlug.has(slug)), recorded: false },
  ];
  const compact = savedRivers.length < 6;
  const showSearch = !compact || (searchOpen && savedRivers.length > 0) || !!savedSearch;
  function toggleSearch() {
    if (showSearch) {
      Keyboard.dismiss();
      setSavedSearch('');
      setSearchOpen(false);
      requestAnimationFrame(() => searchToggle.current?.focus());
    } else {
      setSearchOpen(true);
      requestAnimationFrame(() => searchInput.current?.focus());
    }
  }
  const compareButton = savedSummaries.length >= 2 && !comparisonMode ? (
    <Pressable ref={compareStart} accessibilityRole="button" accessibilityLabel="Compare saved routes"
      style={compact ? styles.headerCompare : styles.compareStart}
      onPress={() => { Keyboard.dismiss(); setCallFilter(null); setComparisonMode(true); }}>
      <MaterialCommunityIcons name="compare-horizontal" accessible={false} size={20} color={compact ? boardInk : colors.accentDeep} />
      {(!compact || !narrow) && <Text style={[styles.compareStartText, compact && styles.headerLabel]}>Compare</Text>}
    </Pressable>
  ) : null;
  const routesList = <SectionList
    keyboardShouldPersistTaps="handled"
    style={styles.screen}
    sections={routeSections}
    stickySectionHeadersEnabled={false}
    keyExtractor={record => record.slug}
    refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void refreshSaved()} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surfaceStrong} />}
    contentContainerStyle={[
      styles.watchList,
      { paddingTop: spacing.sm, paddingBottom: spacing.xl + bottomContentInset + (showComparisonBar && Platform.OS !== 'android' ? comparisonBarHeight : 0) },
    ]}
    ListHeaderComponent={<View style={styles.routesListHeader}>
      <AlertPreferencesNotice />
      <AppRefreshNotice label={hasLoadError ? 'Route details could not be refreshed.' : 'Your saved-route list is still available.'}
        isError={summaryQuery.isError} isStale={summaryQuery.data?.snapshotStatus === 'stale'} retrying={summaryQuery.isFetching}
        dataUpdatedAt={summaryQuery.dataUpdatedAt} onRetry={() => void summaryQuery.refetch()} />
      {showSearch ? <View style={[styles.searchRow, narrow && styles.narrowSearchRow]}>
        <View style={[styles.searchBox, narrow && styles.narrowSearchBox]}>
          <MaterialCommunityIcons name="magnify" size={22} color={colors.textMuted} accessible={false} />
          <TextInput ref={searchInput} style={styles.searchInput} accessibilityLabel="Search saved routes" placeholder="Routes or notes"
            placeholderTextColor={colors.textMuted} value={savedSearch} onChangeText={value => { setCallFilter(null); setSavedSearch(value); }}
            autoCorrect={false} autoCapitalize="none" returnKeyType="search" onSubmitEditing={() => Keyboard.dismiss()} />
          {savedSearch ? <Pressable accessibilityRole="button" accessibilityLabel="Clear saved route search" style={styles.searchClear}
            onPress={() => { setSavedSearch(''); searchInput.current?.focus(); }}><MaterialCommunityIcons name="close" size={20} color={colors.textMuted} /></Pressable> : null}
        </View>
        {!compact && compareButton}
      </View> : null}
      {!comparisonMode && !summaryQuery.isPending && visibleSavedRivers.length > 0 &&
        <SavedCallFilters counts={counts} active={active} onChange={setCallFilter} />}
      {filtering ? <Text accessibilityLiveRegion="polite" style={styles.compareHelp}>Showing {active ? counts[active] : visibleSavedRivers.length} of {savedRivers.length} saved routes.</Text> : null}
      {filtering && savedRivers.length > 0 && visibleSavedRivers.length === 0 ? <SectionCard title="No saved routes match" subtitle="Try a river name, reach, area, or words from your personal notes.">
        <AppButton label="Show all saved routes" variant="secondary" onPress={() => { setSavedSearch(''); Keyboard.dismiss(); }} />
      </SectionCard> : null}
      {savedRivers.length === 0 && !hasLoadError ? <View style={styles.emptyPanel}>
        <View style={styles.emptyIcon}><MaterialCommunityIcons name="bookmark-outline" color={colors.accent} size={26} /></View>
        <Text style={styles.emptyTitle}>No saved routes yet</Text><Text style={styles.emptyBody}>Save repeat routes here, then turn on alerts for the conditions you care about.</Text>
        <View style={styles.emptyActions}><Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => router.push('/')}><Text style={styles.primaryButtonText}>Find today's picks</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={() => router.push('/explore')}><Text style={styles.secondaryButtonText}>Open map</Text></Pressable></View>
      </View> : null}
      {alertsLoadError && savedRivers.length > 0 ? <Text style={styles.compareHelp} accessibilityLabel="Alerts: Unknown">Alert status unavailable</Text> : null}
    </View>}
    renderSectionHeader={({ section }) => !section.title ? null : (
      <View style={styles.virtualSectionHeader}>
        <Text accessibilityRole="header" accessibilityLabel={section.title} style={styles.virtualSectionTitle}>{section.title}</Text>
        {section.key === 'changes' ? <Pressable accessibilityRole="button" style={styles.textAction} onPress={markReviewed}>
          <Text style={styles.compareStartText}>Mark as reviewed</Text>
        </Pressable> : <Text style={styles.compareHelp}>{section.data.length} {section.data.length === 1 ? 'route' : 'routes'}</Text>}
      </View>
    )}
    renderItem={({ item: record, index, section }) => (
      <MotionReveal reducedMotion={reducedMotion} index={index}>
        <SavedWatchRow item={riverLookup.get(record.slug)} unlisted={unlisted.get(record.slug)} loading={summaryQuery.isPending} record={record}
          first={index === 0} last={index === section.data.length - 1}
          comparison={compareSelection} change={changes[record.slug]} onOpen={() => openSaved(record)}
          onMenu={() => { Keyboard.dismiss(); setMenuSlug(record.slug); }} />
      </MotionReveal>
    )}
    ListFooterComponent={<View style={styles.routesListFooter}>
      {(Platform.OS === 'web' || process.env.EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED === '1') && isFocused && savedRivers.length > 0 && !filtering && !active && !comparisonMode ? <AccountBackupInvitation returnTo="/saved?tab=routes" /> : null}
      {!filtering && !active && !comparisonMode ? <RecentRoutes onOpen={slug => router.push({ pathname: '/river/[slug]', params: { slug } })} /> : null}
    </View>}
  />;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
    <View style={styles.header}>
      <BoardTopInset />
      <BoardHeader title="Saved" actions={activeTab === 'routes' && savedRivers.length > 0 ?
        <View style={styles.headerActions}>
          {(!compact || !compareButton || width / fontScale >= 360) && <Text style={styles.routeTotal} accessibilityLabel={`Current calls: ${currentCalls}/${savedRivers.length}`}>
            {savedRivers.length} {savedRivers.length === 1 ? 'route' : 'routes'}
          </Text>}
          {compact && <>
            <Pressable ref={searchToggle} accessibilityRole="button" accessibilityLabel={showSearch ? 'Close saved route search' : 'Search saved routes'}
              accessibilityState={{ expanded: showSearch }} aria-expanded={showSearch} style={styles.searchClear} onPress={toggleSearch}>
              <MaterialCommunityIcons name={showSearch ? 'close' : 'magnify'} size={23} color={boardInk} />
            </Pressable>
            {compareButton}
          </>}
        </View> : null} />
    </View>
    <SavedTabs activeTab={activeTab} onChange={setActiveTab} />
    {activeTab === 'routes' ? routesList : <ScrollView
      key={activeTab}
      keyboardShouldPersistTaps="handled"
      style={styles.screen}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void refreshSaved()} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surfaceStrong} />}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: spacing.sm,
          paddingBottom: spacing.xl + bottomContentInset + (showComparisonBar && Platform.OS !== 'android' ? comparisonBarHeight : 0),
        },
      ]}
    >
      <AlertPreferencesNotice />
      <AppRefreshNotice
        label={activeTab === 'alerts' ? 'Recorded alert choices remain on this device.' : hasLoadError ? 'Route details could not be refreshed.' : 'Your saved-route list is still available.'}
        isError={summaryQuery.isError}
        isStale={summaryQuery.data?.snapshotStatus === 'stale'}
        retrying={summaryQuery.isFetching}
        dataUpdatedAt={summaryQuery.dataUpdatedAt}
        onRetry={() => void summaryQuery.refetch()}
      />
      {activeTab === 'trips' ? <SavedOfflineTrips /> : null}
      {activeTab === 'trips' ? <SavedTripDrafts routeNames={Object.fromEntries([...savedRivers.map(river => [river.slug, river.name]), ...rivers.map(river => [river.river.slug, river.river.name])])} /> : null}
      {activeTab === 'trips' ? <Pressable accessibilityRole="button" style={styles.textAction} onPress={() => router.push('/trips')}>
        <Text style={styles.compareStartText}>Open My trips</Text>
        <MaterialCommunityIcons name="chevron-right" size={19} color={colors.accentDeep} />
      </Pressable> : null}
      {activeTab === 'alerts' && !!alertStatus && !conditionSlugs.includes(statusSlug) &&
        <Text accessibilityLiveRegion="polite" style={styles.alertStatus}>{alertStatus}</Text>}
      {activeTab === 'alerts' && alertGroups.map(group => group.slugs.length > 0 && (
        <SectionCard key={group.title} title={group.title}
          subtitle={group.recorded ? 'Saved on this device. Delivery is unconfirmed.' : undefined}>
          {group.slugs.map(slug => {
            const river = riverLookup.get(slug);
            return <SavedAlertRow key={slug} river={river} saved={records.get(slug)} slug={slug} missing={unlisted.get(slug)}
              alerts={alertsBySlug.get(slug) ?? []} preferencesReady={preferencesReady}
              pendingAlertKey={pendingAlertKey} status={statusSlug === slug ? alertStatus : ''}
              onOpen={() => openBySlug(slug)}
              onTurnOff={alert => void turnOffAlert(alert)}
              onSubmitAlert={threshold => { if (river) void submitSavedRouteAlert(river, threshold); }} />;
          })}
        </SectionCard>
      ))}
      {activeTab === 'alerts' && conditionSlugs.length === 0 && alertsHydrated && !alertsLoadError && !hasLoadError ? <SectionCard
        title="No route alerts recorded" subtitle="Open a route to choose Good or Strong alerts. Manage nearby alerts in notification settings.">
        <AppButton label="Browse routes for alerts" variant="secondary" onPress={() => router.push('/explore')} />
      </SectionCard> : null}
      {activeTab === 'alerts' ? <AppButton label="Open notification settings" variant="secondary"
        icon="bell-outline" onPress={() => router.push('/notifications')} /> : null}
    </ScrollView>}
    {showComparisonBar ? <View style={styles.comparisonBar} ref={routeSelectionRef} testID="saved-route-selection" tabIndex={Platform.OS === 'web' ? -1 : undefined} onLayout={event => setComparisonBarHeight(event.nativeEvent.layout.height)}>
      {savedSummaries.length < 2 && <Text style={styles.compareHelp}>Two saved routes with details are needed.</Text>}
      {comparisonActions.toolbar}
    </View> : null}
    {menuRoute && <SavedOptions route={menuRoute} unlisted={unlisted.get(menuRoute.slug)} onClose={() => setMenuSlug(current => current === menuRoute.slug ? null : current)}
      onEdit={() => { setMenuSlug(null); setNotesRiver(menuRoute); }} onOpen={() => openSaved(menuRoute)} />}
    {notesRiver ? <SavedRouteNotesEditor key={notesRiver.slug} river={notesRiver} onClose={() => setNotesRiver(null)} /> : null}
    <RouteComparisonSheet selectionRef={routeSelectionRef} visible={comparisonVisible} routes={comparedRoutes} location={location}
      snapshot={summaryQuery.data} onClose={() => setComparisonVisible(false)}
      onRemove={slug => setComparedSlugs(current => current.filter(value => value !== slug))}
      onOpen={route => {
        setComparisonVisible(false);
        const slug = route.river.slug;
        router.push({ pathname: '/river/[slug]', params: savedRouteParams(slug, savedRivers.find(item => item.slug === slug)?.landings) });
      }} />
    </KeyboardAvoidingView>
  );
}

function SavedTabs({
  activeTab,
  onChange,
}: {
  activeTab: SavedTab;
  onChange: (tab: SavedTab) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View accessibilityRole="tablist" accessibilityLabel="Saved route sections" style={styles.tabs}>
      <SavedTabButton
        keyboardProps={tabKeyboardProps(0, activeTab === 'routes', 3, (index) => onChange(index === 0 ? 'routes' : index === 1 ? 'alerts' : 'trips'))}
        icon="bookmark-outline"
        label="Saved routes"
        active={activeTab === 'routes'}
        onPress={() => onChange('routes')}
      />
      <SavedTabButton
        keyboardProps={tabKeyboardProps(1, activeTab === 'alerts', 3, (index) => onChange(index === 0 ? 'routes' : index === 1 ? 'alerts' : 'trips'))}
        icon="bell-outline"
        label="Alerts"
        active={activeTab === 'alerts'}
        onPress={() => onChange('alerts')}
      />
      <SavedTabButton
        keyboardProps={tabKeyboardProps(2, activeTab === 'trips', 3, (index) => onChange(index === 0 ? 'routes' : index === 1 ? 'alerts' : 'trips'))}
        icon="briefcase-outline"
        label="Offline"
        active={activeTab === 'trips'}
        onPress={() => onChange('trips')}
      />
    </View>
  );
}

function SavedTabButton({
  keyboardProps,
  icon,
  label,
  active,
  onPress,
}: {
  keyboardProps: ReturnType<typeof tabKeyboardProps>;
  icon: string;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      {...keyboardProps}
      style={[styles.tabButton, active ? styles.tabButtonActive : null]}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      aria-selected={active}
      accessibilityState={{ selected: active }}
    >
      {width / Math.max(1, fontScale) >= 360 ? <MaterialCommunityIcons name={icon as never} color={active ? colors.onAccent : colors.accent} size={18} /> : null}
      <BoardText style={[styles.tabButtonText, active ? styles.tabButtonTextActive : null]}>{label === 'Saved routes' ? 'Routes' : label}</BoardText>
    </Pressable>
  );
}

function recordedAlertSummary(alerts: SavedRouteAlertRecord[]) {
  const thresholds = ['good', 'strong'] as const;
  const labelsFor = (method: 'push' | 'email') => thresholds.filter(threshold => alerts.some(alert => alert.threshold === threshold && alert.deliveryMethod === method)).map(alertThresholdLabel).join(', ');
  const phone = labelsFor('push');
  const email = labelsFor('email');
  return [phone ? `Phone alerts: ${phone}` : null, email ? `Email alerts: ${email}` : null].filter(Boolean).join(' · ');
}

function SavedAlertRow({
  river, saved, slug, status, missing,
  alerts,
  preferencesReady,
  pendingAlertKey,
  onOpen,
  onTurnOff, onSubmitAlert,
}: {
  river?: RiverSummaryApiItem;
  missing?: UnlistedRoute;
  saved?: SavedRiverRecord;
  slug: string;
  status: string;
  alerts: SavedRouteAlertRecord[];
  preferencesReady: boolean;
  pendingAlertKey: string | null;
  onOpen: () => void;
  onTurnOff: (alert: SavedRouteAlertRecord) => void;
  onSubmitAlert: (threshold: RiverAlertThreshold) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const [confirm, setConfirm] = useState<SavedRouteAlertRecord | null>(null);
  const { fontScale } = useWindowDimensions();
  // Reserve label space before wrapping. Android can clip the last word
  // when the button is sized solely from its text's intrinsic width.
  const confirmButton = { flexGrow: 1, flexBasis: 116 * Math.max(1, fontScale) };
  const summary = recordedAlertSummary(alerts);
  const hasPhone = alerts.some(alert => alert.deliveryMethod === 'push');
  const canAdd = !!river && river.river.scoreEligibility !== 'planning';
  const name = river?.river.name ?? saved?.name ?? slug.replace(/-/g, ' ');
  const reach = river?.river.reach ?? saved?.reach;
  const label = reach ? name + ': ' + reach : name;
  return (
    <View style={styles.savedAlertRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={river ? 'Open ' + label : 'Open alert route: ' + name}
        accessibilityHint={summary || undefined} style={styles.savedAlertCopy} onPress={onOpen}>
        <Text style={styles.savedAlertName}>{name}</Text>
        {!!reach && <Text style={styles.savedAlertReach}>{reach}</Text>}
        {!!summary && !expanded && <Text style={styles.savedAlertState}>{summary}</Text>}
        {!preferencesReady && <Text style={styles.savedAlertReach}>Saved alert choice unavailable</Text>}
        {!river && <Text style={styles.savedAlertReach}>{missing ? unavailableCopy(missing) : 'Route details unavailable'}</Text>}
      </Pressable>
      {(canAdd || !!summary) && preferencesReady ? <Pressable style={[styles.bellButton, expanded && styles.bellExpanded]}
        accessibilityRole="button" accessibilityLabel={'Phone alerts for ' + label} accessibilityState={{ expanded }}
        aria-expanded={expanded} onPress={() => { setConfirm(null); setExpanded(value => !value); }}>
        <MaterialCommunityIcons name={expanded ? 'chevron-up' : summary ? 'bell-outline' : 'bell-plus-outline'}
          size={21} color={colors.accentDeep} />
      </Pressable> : <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />}
      {expanded && preferencesReady && <View style={styles.savedAlertActions}>
        {confirm && alerts.includes(confirm) ? <>
          <Text style={styles.alertPrompt}>Turn off {alertThresholdLabel(confirm.threshold)} alerts on this phone for {name}?</Text>
          <AppButton label="Keep alert" style={confirmButton} variant="secondary" disabled={!!pendingAlertKey} onPress={() => setConfirm(null)} />
          <AppButton label="Turn off" style={confirmButton} disabled={!!pendingAlertKey} onPress={() => { onTurnOff(confirm); setConfirm(null); }} />
        </> : <>
          {(canAdd || hasPhone) && <Text style={styles.alertPrompt}>
            {hasPhone ? 'Tap a saved phone alert for removal options.' : 'Choose one or both phone alerts.'}
          </Text>}
          {(['good', 'strong'] as const).map(threshold => {
            const pending = pendingAlertKey === slug + ':' + threshold;
            const savedPhone = alerts.find(alert => alert.threshold === threshold && alert.deliveryMethod === 'push');
            if (!savedPhone && !canAdd) return null;
            const selected = !!savedPhone;
            return (
              <Pressable key={threshold} accessibilityRole="button"
                style={[styles.alertMiniButton, selected && styles.alertMiniButtonSelected, !!pendingAlertKey && styles.alertMiniButtonDisabled]}
                accessibilityLabel={`${alertThresholdLabel(threshold)} phone alert for ${label}`}
                accessibilityHint={selected ? 'Review turning this alert off' : 'Set up this alert'}
                accessibilityState={{ disabled: !!pendingAlertKey, busy: pending, selected }}
                aria-busy={pending} aria-pressed={selected} disabled={!!pendingAlertKey}
                onPress={() => savedPhone ? setConfirm(savedPhone) : onSubmitAlert(threshold)}>
                <Text style={[styles.alertMiniButtonText, selected && styles.alertMiniButtonTextSelected]}>
                  {pending ? '…' : alertThresholdLabel(threshold) + (selected ? ' · Saved' : '')}
                </Text>
              </Pressable>
            );
          })}
          {alerts.some(alert => alert.deliveryMethod === 'email') &&
            <Text style={styles.alertStatus}>{recordedAlertSummary(alerts.filter(alert => alert.deliveryMethod === 'email'))}. Use the unsubscribe link in the email to stop delivery.</Text>}
        </>}
      </View>}
      {!!status && <Text accessibilityLiveRegion="polite" style={styles.alertStatus}>{status}</Text>}
    </View>
  );
}

function groupSavedRoutes(rivers: RiverSummaryApiItem[]) {
  return rivers.reduce(
    (groups, river) => {
      groups[routeDecisionPresentation(river).call].push(river);

      return groups;
    },
    {
      paddle: [] as RiverSummaryApiItem[],
      watch: [] as RiverSummaryApiItem[],
      unavailable: [] as RiverSummaryApiItem[],
      skip: [] as RiverSummaryApiItem[],
    }
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  header: { backgroundColor: boardGreen },
  narrowSearchRow: { flexDirection: 'column', alignItems: 'stretch' },
  narrowSearchBox: { flexGrow: 0, flexBasis: 'auto', width: '100%' },

  searchRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  searchBox: { flexGrow: 1, flexBasis: 135, flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingLeft: spacing.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong, gap: spacing.xs },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, color: colors.text, fontSize: 15, paddingVertical: spacing.sm, paddingRight: spacing.sm },
  searchClear: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  compareStart: { justifyContent: 'center', minHeight: 44, padding: spacing.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  compareStartText: { color: colors.accentDeep, fontSize: 14, lineHeight: 20, fontWeight: '700', flexShrink: 1 },
  watchList: { paddingHorizontal: spacing.md },
  headerActions: { marginVertical: -6, flexDirection: 'row', alignItems: 'center', gap: 2 },
  headerCompare: { minWidth: 44, minHeight: 44, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  headerLabel: { color: boardInk },
  routeTotal: { fontSize: 14, fontWeight: '600', color: boardInk },
  // Keep Android's keyboard scroll viewport above the actions. Overlaying
  // the list makes the OS scroll focused controls behind the bar.
  comparisonBar: { position: Platform.OS === 'android' ? 'relative' : 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong },
  comparisonActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  textAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4, paddingHorizontal: 4 },
  selectionCount: { color: colors.text, fontWeight: '700', fontSize: 13, flexGrow: 1 },

  compareHelp: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
  },
  routesListHeader: { gap: spacing.sm, paddingBottom: spacing.sm },
  routesListFooter: { gap: spacing.md, paddingTop: spacing.md },
  virtualSectionHeader: { paddingVertical: spacing.sm, justifyContent: 'space-between', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.canvas },
  virtualSectionTitle: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '800' },
  tabs: {
    marginHorizontal: spacing.md, marginTop: spacing.sm,
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentSoft,
    padding: 4,
    flexDirection: 'row',
    gap: 4,
  },
  tabButton: {
    minHeight: 44, flex: 1,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: 2,
  },
  tabButtonActive: {
    backgroundColor: colors.accent,
  },
  tabButtonText: {
    flexShrink: 1,
    color: colors.accent,
    fontSize: 13,
    fontWeight: '900',
  },
  tabButtonTextActive: {
    color: colors.onAccent,
  },
  bellButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  bellExpanded: { borderWidth: 1, borderColor: colors.accent },
  alertPrompt: { width: '100%', color: colors.text, fontSize: 13, fontWeight: '700' },
  savedAlertRow: {
    borderTopWidth: 1, borderColor: colors.border, paddingVertical: spacing.sm,
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm,
  },
  savedAlertCopy: { flex: 1, minHeight: 44, justifyContent: 'center', gap: 3 },
  savedAlertName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  savedAlertReach: { color: colors.textMuted, fontSize: 13 },
  savedAlertState: { color: colors.accentDeep, fontSize: 13, fontWeight: '700' },
  savedAlertActions: {
    width: '100%',
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 6,
  },
  alertMiniButton: {
    flexGrow: 1, flexBasis: 105,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  alertMiniButtonSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  alertMiniButtonDisabled: {
    opacity: 0.6,
  },
  alertMiniButtonText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  alertMiniButtonTextSelected: {
    color: colors.onAccent,
  },
  alertStatus: {
    width: '100%',
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  emptyPanel: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
  },
  emptyBody: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  emptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  primaryButton: {
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '900',
  },
  secondaryButton: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  secondaryButtonText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '900',
  },
});
