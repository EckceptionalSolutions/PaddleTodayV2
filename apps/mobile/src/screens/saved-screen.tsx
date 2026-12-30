import { savedTabSummarySlugs } from '../lib/saved-summary-scope';
import { MotionReveal } from '../components/motion-reveal';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { ComparisonChoice, useComparisonActions, type ComparisonActions } from '../components/comparison-choice';
import { RouteComparisonSheet } from '../components/route-comparison-sheet';
import { ROUTE_COMPARISON_LIMIT, toggleRouteComparison } from '../lib/route-comparison';
import { useStoredLocation } from '../hooks/use-stored-location';
import { selectionKeyboardProps } from '../lib/selection-keyboard';
import { AppButton } from '../components/app-button';
import { AlertPreferencesNotice } from '../components/alert-preferences-notice';
import { boardGreen, BoardHeader } from '../components/board-design';
import { SavedNoteAction, SavedRouteNotes, SavedRouteNotesEditor } from '../components/saved-route-notes';
import { AccountBackupInvitation } from '../components/account-backup-invitation';
import { SavedTripDrafts } from '../components/saved-trip-drafts';
import { SavedOfflineTrips } from '../components/offline-trip-actions';
import { RecentRoutes } from '../components/recent-routes';
import type { SavedRiverRecord } from '../providers/saved-rivers-provider';
import { selectedSegmentLine } from '../river-detail/detail-format';
import { useSavedRouteChanges } from '../hooks/use-saved-route-changes';
import {
  formatRouteSegmentLabel,
  createRouteSearch, routeSearchText,
  routeAccessPoints,
  routeSelectionFacts,
  routeSegmentSummary,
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
import { RiverCard } from '../components/river-card';
import { SectionCard } from '../components/section-card';
import { SaveToggleButton } from '../components/save-toggle-button';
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
  const narrow = width / Math.max(1, fontScale) < 350;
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
  const [savedSearch, setSavedSearch] = useState('');
  const params = useLocalSearchParams<{ tab?: string | string[] }>();
  const requestedTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const insets = useSafeAreaInsets();
  const bottomContentInset = androidBottomInset(insets.bottom);
  const isFocused = useIsFocused();
  const createAlertMutation = useCreateRiverAlertMutation();
  const { savedRivers, isHydrated, hasLoadError, isSaved, toggleSavedRiver } = useSavedRivers();
  const { recordRouteAlert, alertsBySlug, isHydrated: alertsHydrated, loadError: alertsLoadError } = useAlertPreferences();
  const [activeTab, setActiveTabState] = useState<SavedTab>(() => requestedTab === 'offline' || requestedTab === 'trips' ? 'trips'
    : requestedTab === 'routes' || requestedTab === 'alerts' ? requestedTab : savedTabSession);
  const setActiveTab = (tab: SavedTab) => { savedTabSession = tab; setActiveTabState(tab); };
  useEffect(() => {
    if (requestedTab === 'offline') setActiveTab('trips');
    else if (requestedTab === 'alerts' || requestedTab === 'routes' || requestedTab === 'trips') setActiveTab(requestedTab);
  }, [requestedTab]);
  const savedSlugs = useMemo(() => savedRivers.map(route => route.slug), [savedRivers]);
  const conditionSlugs = useMemo(() => [...new Set([...savedSlugs, ...alertsBySlug.keys()])], [savedSlugs, alertsBySlug]);
  const requestedSlugs = savedTabSummarySlugs(activeTab, savedSlugs, conditionSlugs);
  const summaryQuery = useRiverSummaryQuery(
    isFocused && isHydrated && alertsHydrated && Boolean(requestedSlugs?.length),
    { slugs: requestedSlugs ?? savedSlugs },
    activeTab === 'routes' && conditionSlugs.length > savedSlugs.length ? conditionSlugs : undefined,
  );
  const [alertStatus, setAlertStatus] = useState('');
  const [pendingAlertKey, setPendingAlertKey] = useState<string | null>(null);
  const alertSubmissionInFlight = useRef(false);
  const [notesRiver, setNotesRiver] = useState<SavedRiverRecord | null>(null);

  const rivers = useMemo(() => summaryQuery.data?.rivers ?? [], [summaryQuery.data?.rivers]);
  const riverLookup = useMemo(() => new Map(rivers.map(river => [river.river.slug, river])), [rivers]);
  const savedSummaries = useMemo(() => savedRivers
    .map((savedRiver) => riverLookup.get(savedRiver.slug))
    .filter((river): river is NonNullable<typeof river> => Boolean(river)), [savedRivers, riverLookup]);
  const alertSummaries = useMemo(() => conditionSlugs.flatMap(slug => riverLookup.has(slug) ? [riverLookup.get(slug)!] : []), [conditionSlugs, riverLookup]);
  const missingAlertSlugs = useMemo(() => conditionSlugs.filter(slug => !riverLookup.has(slug)), [conditionSlugs, riverLookup]);
  const savedAlertCount = useMemo(
    () => savedRivers.filter((river) => alertsBySlug.has(river.slug)).length,
    [alertsBySlug, savedRivers]
  );
  const changes = useSavedRouteChanges(savedRivers, rivers, activeTab !== 'trips' && isHydrated && summaryQuery.isSuccess && !summaryQuery.isFetching && summaryQuery.data?.snapshotStatus !== 'stale');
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
    .filter(({ text, state }) => search.matches(text, state))
    .map(({ record }) => record), [filtering, savedRivers, searchIndex, search]);
  const visibleGroups = useMemo(() => {
    if (!filtering) return savedGroups;
    return groupSavedRoutes(visibleSavedRivers.flatMap(record => riverLookup.get(record.slug) ?? []));
  }, [filtering, savedGroups, visibleSavedRivers, riverLookup]);

  useEffect(() => {
    if (rivers.length === 0) return;
    setComparedSlugs(current => {
      const next = current.filter(slug => isSaved(slug) && riverLookup.has(slug));
      return next.length === current.length ? current : next;
    });
  }, [isSaved, riverLookup, rivers]);
  const comparedRoutes = comparedSlugs.flatMap(slug => riverLookup.has(slug) ? [riverLookup.get(slug)!] : []);
  const comparisonActions = useComparisonActions(<View style={styles.comparisonActions}>
    <AppButton label={`Compare (${comparedRoutes.length})`} accessibilityLabel={`Compare ${comparedRoutes.length} selected saved ${comparedRoutes.length === 1 ? 'route' : 'routes'}`}
      disabled={comparedRoutes.length < 2} onPress={() => { Keyboard.dismiss(); setComparisonVisible(true); }} />
    <AppButton label="Cancel comparison" variant="secondary" onPress={cancelComparison} />
  </View>);
  const compareSelection: SavedComparisonSelection | undefined = comparisonMode ? {
    actions: comparisonActions,
    slugs: comparedSlugs,
    toggle: slug => { Keyboard.dismiss(); setComparedSlugs(current => toggleRouteComparison(current, slug, savedSummaries.map(route => route.river.slug))); },
  } : undefined;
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

  if (!isHydrated) {
    return (
      <AppLoadingState title="Loading saved routes" />
    );
  }

  const routeSections = [
    { key: 'paddle', title: 'Paddle today', data: visibleGroups.paddle },
    { key: 'watch', title: 'Watch closely', data: visibleGroups.watch },
    { key: 'unavailable', title: 'Call unavailable', data: visibleGroups.unavailable },
    { key: 'skip', title: 'Skip today', data: visibleGroups.skip },
  ].filter(section => section.data.length > 0);

  const currentCalls = savedGroups.paddle.length + savedGroups.watch.length + savedGroups.skip.length;
  const alertCount = alertsHydrated && !alertsLoadError ? `${savedAlertCount}/${savedRivers.length}` : 'Unknown';
  const routesList = <SectionList
    keyboardShouldPersistTaps="handled"
    style={styles.screen}
    sections={routeSections}
    keyExtractor={river => river.river.slug}
    refreshControl={<RefreshControl refreshing={summaryQuery.isFetching} onRefresh={() => void summaryQuery.refetch()} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surfaceStrong} />}
    contentContainerStyle={[
      styles.content,
      { paddingTop: spacing.sm, paddingBottom: spacing.xl + bottomContentInset + (showComparisonBar && Platform.OS !== 'android' ? comparisonBarHeight : 0) },
    ]}
    ListHeaderComponent={<View style={styles.routesListHeader}>
      <AlertPreferencesNotice />
      <AppRefreshNotice label={hasLoadError ? 'Route details could not be refreshed.' : 'Your saved-route list is still available.'}
        isError={summaryQuery.isError} isStale={summaryQuery.data?.snapshotStatus === 'stale'} retrying={summaryQuery.isFetching}
        dataUpdatedAt={summaryQuery.dataUpdatedAt} onRetry={() => void summaryQuery.refetch()} />
      {savedRivers.length > 0 && !filtering ? (
        <Text style={styles.compareHelp} accessibilityLabel={`Current calls: ${currentCalls}/${savedRivers.length}`}>
          {currentCalls}/{savedRivers.length} current calls
        </Text>
      ) : null}
      {savedRivers.length > 1 || savedSearch.length > 0 ? <View style={[styles.searchRow, narrow && styles.narrowSearchRow]}>
        <View style={[styles.searchBox, narrow && styles.narrowSearchBox]}>
          <MaterialCommunityIcons name="magnify" size={22} color={colors.textMuted} accessible={false} />
          <TextInput ref={searchInput} style={styles.searchInput} accessibilityLabel="Search saved routes" placeholder="Routes or notes"
            placeholderTextColor={colors.textMuted} value={savedSearch} onChangeText={setSavedSearch}
            autoCorrect={false} autoCapitalize="none" returnKeyType="search" onSubmitEditing={() => Keyboard.dismiss()} />
          {savedSearch ? <Pressable accessibilityRole="button" accessibilityLabel="Clear saved route search" style={styles.searchClear}
            onPress={() => { setSavedSearch(''); searchInput.current?.focus(); }}><MaterialCommunityIcons name="close" size={20} color={colors.textMuted} /></Pressable> : null}
        </View>
        {savedSummaries.length >= 2 && !comparisonMode ? <Pressable ref={compareStart} accessibilityRole="button" accessibilityLabel="Compare saved routes" style={styles.compareStart} onPress={() => setComparisonMode(true)}>
          <MaterialCommunityIcons name="compare-horizontal" accessible={false} size={20} color={colors.accentDeep} /><Text style={styles.compareStartText}>Compare</Text>
        </Pressable> : null}
      </View> : null}
      {filtering ? <Text accessibilityLiveRegion="polite" style={styles.compareHelp}>Showing {visibleSavedRivers.length} of {savedRivers.length} saved routes.</Text> : null}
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
    renderSectionHeader={({ section }) => (
      <View style={styles.virtualSectionHeader}>
        <Text accessibilityRole="header" accessibilityLabel={section.title} style={styles.virtualSectionTitle}>{section.title}</Text>
        <Text style={styles.compareHelp}>{section.data.length} {section.data.length === 1 ? 'route' : 'routes'}</Text>
      </View>
    )}
    renderItem={({ item, index }) => <MotionReveal reducedMotion={reducedMotion} index={index}><SavedRouteListItem comparison={compareSelection} river={item} changes={changes} savedRivers={savedRivers}
      onEditNotes={setNotesRiver} isSaved={isSaved} onToggleSaved={toggleSavedRiver}
      onOpen={(slug, landings) => router.push({ pathname: '/river/[slug]', params: savedRouteParams(slug, landings) })} /></MotionReveal>}
    ListFooterComponent={<View style={styles.routesListFooter}>
      {visibleSavedRivers.some(route => !riverLookup.has(route.slug)) ? <SectionCard
        title={summaryQuery.isPending ? 'Checking saved routes' : 'Saved routes without a call'}
        subtitle={summaryQuery.isPending ? 'Your list is ready while current calls load.' : 'Still saved. You can open route details or try refreshing the calls.'}
      ><View style={styles.list}>{visibleSavedRivers.filter(river => !riverLookup.has(river.slug)).map(river => <View key={river.slug} style={styles.savedFallbackCard}>
        <View style={styles.savedFallbackCopy}><Pressable accessibilityRole="link" accessibilityLabel={`Open ${river.name}: ${river.reach}`} onPress={() => router.push({ pathname: '/river/[slug]', params: savedRouteParams(river.slug, river.landings) })}>
          <Text style={styles.savedFallbackName}>{river.name}</Text><Text style={styles.savedFallbackReach}>{river.reach}</Text></Pressable>
          <Text style={styles.savedFallbackNote}>{summaryQuery.isPending ? 'Loading current call…' : 'Current call unavailable.'}</Text>
          <SavedRouteNotes river={river} />
          <View style={styles.routeActions}>
            <SavedNoteAction river={river} onEdit={setNotesRiver} />
            <SaveToggleButton routeSlug={river.slug} routeLabel={`${river.name}: ${river.reach}`} saved onPress={() => void toggleSavedRiver(river)} />
          </View>
        </View></View>)}</View></SectionCard> : null}
      {(Platform.OS === 'web' || process.env.EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED === '1') && isFocused && savedRivers.length > 0 && !filtering && !comparisonMode ? <AccountBackupInvitation returnTo="/saved?tab=routes" /> : null}
      {!filtering && !comparisonMode ? <RecentRoutes onOpen={slug => router.push({ pathname: '/river/[slug]', params: { slug } })} /> : null}
    </View>}
  />;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
    <View style={[styles.header, { paddingTop: insets.top }]}>
      <BoardHeader title="Saved" />
    </View>
    <SavedTabs activeTab={activeTab} onChange={setActiveTab} />
    {activeTab === 'routes' ? routesList : <ScrollView
      key={activeTab}
      keyboardShouldPersistTaps="handled"
      style={styles.screen}
      refreshControl={<RefreshControl refreshing={summaryQuery.isFetching} onRefresh={() => void summaryQuery.refetch()} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surfaceStrong} />}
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
      <Text style={styles.subtitle}>
        {activeTab === 'trips' ? 'Downloaded routes stay on this device. Resume a route preparation draft below.' : 'Manage alerts for individual routes.'}
      </Text>
      {activeTab === 'trips' ? <SavedOfflineTrips /> : null}
      {activeTab === 'trips' ? <SavedTripDrafts routeNames={Object.fromEntries([...savedRivers.map(river => [river.slug, river.name]), ...rivers.map(river => [river.river.slug, river.river.name])])}
        onResume={record => router.push({ pathname: '/river/[slug]', params: { slug: record.target.routeSlug,
          putin: record.target.putInId ?? '', takeout: record.target.takeOutId ?? '', prepare: Date.now().toString() } })} /> : null}
      {activeTab === 'trips' ? <AppButton label="Open My trips" icon="calendar-outline" variant="secondary" onPress={() => router.push('/trips')} /> : null}
      {activeTab === 'alerts' && savedRivers.length > 0 ? <Text style={styles.compareHelp}>Saved routes with alerts: {alertCount}</Text> : null}
      {activeTab === 'alerts' && alertSummaries.length > 0 ? (
        <SectionCard
          title="Condition alerts"
          subtitle="Choices saved on this device. Delivery is unconfirmed. Check the route directly for updates."
        >
          <View style={styles.alertRouteList}>
            {alertSummaries.map((river) => (
              <SavedAlertRow
                key={river.river.slug}
                river={river}
                alerts={alertsBySlug.get(river.river.slug) ?? []}
                preferencesReady={alertsHydrated && !alertsLoadError}
                pendingAlertKey={pendingAlertKey}
                onOpen={() => router.push({ pathname: '/river/[slug]', params: { slug: river.river.slug } })}
                onSubmitAlert={(threshold) => void submitSavedRouteAlert(river, threshold)}
              />
            ))}
          </View>
          {alertStatus ? <Text accessibilityLiveRegion="polite" style={styles.alertStatus}>{alertStatus}</Text> : null}
        </SectionCard>
      ) : null}

      {activeTab === 'alerts' && missingAlertSlugs.length > 0 ? (
        <SectionCard
          title="Alert routes without current details"
          subtitle="Recorded choices remain available. Open a route or refresh to load its controls."
        >
          {missingAlertSlugs.map(slug => {
            const saved = savedRivers.find(route => route.slug === slug);
            const name = saved?.name ?? slug.replace(/-/g, ' ');
            const summary = recordedAlertSummary(alertsBySlug.get(slug) ?? []);
            return <View key={slug} style={styles.list}><View style={styles.alertEmptyPanel}>
            <MaterialCommunityIcons name="bell-alert-outline" color={colors.accent} size={24} />
            <View style={styles.alertEmptyCopy}>
              <Text style={styles.alertEmptyTitle}>{name}</Text>
              {saved?.reach ? <Text style={styles.alertEmptyBody}>{saved.reach}</Text> : null}
              <Text style={styles.alertEmptyBody}>
                {summary || (alertsHydrated && !alertsLoadError ? 'No recorded alert on this device.' : 'Recorded alert choice unavailable.')}
              </Text>
            </View>
          </View><AppButton label="Open route" accessibilityLabel={`Open alert route: ${name}`} variant="secondary"
            onPress={() => router.push({ pathname: '/river/[slug]', params: { slug } })} /></View>;
          })}
        </SectionCard>
      ) : null}
      {activeTab === 'alerts' && conditionSlugs.length === 0 && alertsHydrated && !alertsLoadError && !hasLoadError ? <SectionCard
        title="No route alerts recorded" subtitle="Open a route to choose Good or Strong alerts. Manage nearby alerts in notification settings.">
        <AppButton label="Browse routes for alerts" variant="secondary" onPress={() => router.push('/explore')} />
      </SectionCard> : null}
      {activeTab === 'alerts' ? <AppButton label="Open notification settings" variant="secondary"
        icon="bell-outline" onPress={() => router.push('/notifications')} /> : null}
    </ScrollView>}
    {showComparisonBar ? <View style={styles.comparisonBar} ref={routeSelectionRef} testID="saved-route-selection" tabIndex={Platform.OS === 'web' ? -1 : undefined} onLayout={event => setComparisonBarHeight(event.nativeEvent.layout.height)}>
      <Text accessibilityLiveRegion="polite" style={styles.compareHelp}>{comparedRoutes.length} of {ROUTE_COMPARISON_LIMIT} selected. {savedSummaries.length < 2 ? 'Two saved routes with details are needed.' : comparedRoutes.length < 2 ? 'Select at least two saved routes.' : 'Ready to compare.'}</Text>
      {comparisonActions.toolbar}
    </View> : null}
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
      <Text style={[styles.tabButtonText, active ? styles.tabButtonTextActive : null]}>{label === 'Saved routes' ? 'Routes' : label}</Text>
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
  river,
  alerts,
  preferencesReady,
  pendingAlertKey,
  onOpen,
  onSubmitAlert,
}: {
  river: RiverSummaryApiItem;
  alerts: SavedRouteAlertRecord[];
  preferencesReady: boolean;
  pendingAlertKey: string | null;
  onOpen: () => void;
  onSubmitAlert: (threshold: RiverAlertThreshold) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const summary = recordedAlertSummary(alerts);
  return (
    <View style={styles.savedAlertRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${river.river.name}: ${river.river.reach}`} style={styles.savedAlertCopy} onPress={onOpen}>
        <Text style={styles.savedAlertName}>{river.river.name}</Text>
        <Text style={styles.savedAlertReach}>{river.river.reach}</Text>
        <Text style={styles.savedAlertState}>
          {summary || (preferencesReady ? 'No alert saved' : 'Saved alert choice unavailable')}
        </Text>
      </Pressable>
      <View style={styles.savedAlertActions}>
        {(['good', 'strong'] as const).map((threshold) => {
          const pending = pendingAlertKey === `${river.river.slug}:${threshold}`;
          const selected = alerts.some(alert => alert.threshold === threshold && alert.deliveryMethod === 'push');
          return (
            <Pressable
              key={threshold}
              style={[styles.alertMiniButton, selected ? styles.alertMiniButtonSelected : null, pendingAlertKey ? styles.alertMiniButtonDisabled : null]}
              accessibilityRole="button"
              accessibilityLabel={`${alertThresholdLabel(threshold)} phone alert for ${river.river.name}: ${river.river.reach}`}
              accessibilityState={{ disabled: Boolean(pendingAlertKey), busy: pending, selected }}
              aria-busy={pending}
              aria-pressed={selected}
              disabled={Boolean(pendingAlertKey)}
              onPress={() => onSubmitAlert(threshold)}
            >
              <Text style={[styles.alertMiniButtonText, selected ? styles.alertMiniButtonTextSelected : null]}>
                {pending ? '...' : `${alertThresholdLabel(threshold)}${selected ? ' · Saved' : ''}`}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function SavedRouteListItem({
  comparison,
  river,
  changes,
  savedRivers,
  onEditNotes,
  isSaved,
  onToggleSaved,
  onOpen,
}: {
  comparison?: SavedComparisonSelection;
  river: RiverSummaryApiItem;
  changes: Record<string, string[]>;
  savedRivers: SavedRiverRecord[];
  onEditNotes: (river: SavedRiverRecord) => void;
  isSaved: (slug: string) => boolean;
  onToggleSaved: (river: { slug: string; riverId?: string; name: string; reach: string }) => void | Promise<void>;
  onOpen: (slug: string, landings?: SavedRiverRecord['landings']) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const savedRiver = savedRivers.find((item) => item.slug === river.river.slug);
  const pair = savedRiver?.landings;
  const points = pair ? routeAccessPoints(river.river) : [];
  const facts = pair ? routeSelectionFacts(river.river, points, pair.putin, pair.takeout) : null;
  const segmentLabel = facts
    ? facts.connected ? selectedSegmentLine(facts) : 'Review saved access points'
    : formatRouteSegmentLabel(routeSegmentSummary(river.river), null);
  return (
    <View style={styles.virtualRouteItem}>
      {comparison ? <SavedCompareChoice river={river} comparison={comparison} /> : null}
      <RiverCard
        river={river}
        changes={changes[river.river.slug]}
        compact
        rowAction={savedRiver ? <SavedNoteAction river={savedRiver} onEdit={onEditNotes} /> : undefined}
        saved={isSaved(river.river.slug)}
        onToggleSaved={() => void onToggleSaved({ slug: river.river.slug, riverId: river.river.riverId, name: river.river.name, reach: river.river.reach })}
        onPress={() => onOpen(river.river.slug, pair)}
        segmentLabel={segmentLabel}
        showFullRouteEstimates={!pair}
        segmentEndpointLabel={pair && facts?.connected
          ? `${points.find(point => point.id === pair.putin)?.name} to ${points.find(point => point.id === pair.takeout)?.name}`
          : undefined}
      />
      {savedRiver ? <SavedRouteNotes river={savedRiver} /> : null}
    </View>
  );
}

function SavedCompareChoice({ river, comparison }: { river: RiverSummaryApiItem; comparison: SavedComparisonSelection }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const selected = comparison.slugs.includes(river.river.slug);
  const disabled = !selected && comparison.slugs.length >= ROUTE_COMPARISON_LIMIT;
  const toggle = () => comparison.toggle(river.river.slug);
  return <ComparisonChoice actions={comparison.actions}>
    <Pressable accessibilityRole="checkbox" accessibilityLabel={`Compare route: ${river.river.name}: ${river.river.reach}`}
      accessibilityHint={disabled ? 'Remove a route from the comparison to choose another.' : 'Select up to three saved routes.'}
      aria-checked={selected} accessibilityState={{ checked: selected, disabled }} disabled={disabled}
      onPress={toggle} {...selectionKeyboardProps(toggle, disabled)} style={[styles.compareChoice, disabled ? styles.compareChoiceDisabled : null]}>
      <MaterialCommunityIcons name={selected ? 'checkbox-marked-outline' : 'checkbox-blank-outline'} size={22} color={colors.accent} />
      <Text style={styles.compareStartText}>{river.river.name} · {river.river.reach}</Text>
    </Pressable>
  </ComparisonChoice>;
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
  narrowSearchBox: { flexGrow: 0, flexBasis: 'auto' },
  routeActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.xs },
  searchRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  searchBox: { flexGrow: 1, flexBasis: 158, flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingLeft: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong, gap: spacing.xs },
  searchInput: { flex: 1, minWidth: 0, minHeight: 48, color: colors.text, fontSize: 15, paddingVertical: spacing.sm, paddingRight: spacing.sm },
  searchClear: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  compareStart: { justifyContent: 'center', minHeight: 44, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surfaceStrong, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  compareStartText: { color: colors.accentDeep, fontSize: 14, lineHeight: 20, fontWeight: '700', flexShrink: 1 },
  compareChoice: { minHeight: 44, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  compareChoiceDisabled: { opacity: 0.5 },
  // Keep Android's keyboard scroll viewport above the actions. Overlaying
  // the list makes the OS scroll focused controls behind the bar.
  comparisonBar: { position: Platform.OS === 'android' ? 'relative' : 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.md, gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong },
  comparisonActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  compareHelp: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
  },
  routesListHeader: { gap: spacing.sm },
  routesListFooter: { gap: spacing.md, paddingTop: spacing.md },
  virtualSectionHeader: { paddingVertical: spacing.sm, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.canvas },
  virtualSectionTitle: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '800' },
  virtualRouteItem: { gap: spacing.xs, paddingBottom: spacing.md },
  subtitle: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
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
  list: {
    gap: spacing.sm,
  },
  alertRouteList: { gap: spacing.sm },
  savedAlertRow: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  savedAlertCopy: {
    flex: 1,
    minWidth: 150,
    gap: 2,
  },
  savedAlertName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  savedAlertReach: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  savedAlertState: {
    color: colors.accentDeep,
    fontSize: 11,
    fontWeight: '800',
  },
  savedAlertActions: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 6,
  },
  alertMiniButton: {
    minWidth: 54,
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
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  alertEmptyPanel: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  alertEmptyCopy: {
    flex: 1,
    gap: 3,
  },
  alertEmptyTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  alertEmptyBody: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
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
  savedFallbackCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  savedFallbackCopy: {
    gap: 4,
  },
  savedFallbackName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  savedFallbackReach: {
    color: colors.textMuted,
    fontSize: 14,
  },
  savedFallbackNote: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
});
