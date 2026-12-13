import { savedTabSummarySlugs } from '../lib/saved-summary-scope';
import { stateAbbreviation } from '../lib/state-labels';
import { MotionReveal } from '../components/motion-reveal';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { ComparisonChoice, useComparisonActions, type ComparisonActions } from '../components/comparison-choice';
import { RouteComparisonSheet } from '../components/route-comparison-sheet';
import { ROUTE_COMPARISON_LIMIT, toggleRouteComparison } from '../lib/route-comparison';
import { useStoredLocation } from '../hooks/use-stored-location';
import { selectionKeyboardProps } from '../lib/selection-keyboard';
import { AppButton } from '../components/app-button';
import { AlertPreferencesNotice } from '../components/alert-preferences-notice';
import { SavedRouteNotes, SavedRouteNotesEditor } from '../components/saved-route-notes';
import { AccountBackupInvitation } from '../components/account-backup-invitation';
import { SavedTripDrafts } from '../components/saved-trip-drafts';
import { SavedOfflineTrips } from '../components/offline-trip-actions';
import { RecentRoutes } from '../components/recent-routes';
import type { SavedRiverRecord } from '../providers/saved-rivers-provider';
import { useSavedRouteChanges } from '../hooks/use-saved-route-changes';
import {
  formatRouteSegmentLabel,
  normalizeSearchText,
  routeSegmentSummary,
  type RiverAlertThreshold,
  type RiverSummaryApiItem,
} from '@paddletoday/api-contract';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, TextInput, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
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

export default function SavedScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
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
  const [alertStatus, setAlertStatus] = useState('You will get a phone notification when a route reaches your selected call.');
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
    const text = normalizeSearchText([record.name, record.reach, record.notes, details?.state,
      details?.state && stateAbbreviation(details.state), details?.region].filter(Boolean).join(' '));
    return { record, text };
  }), [savedRivers, riverLookup]);
  const searchTerms = useMemo(() => normalizeSearchText(savedSearch).split(' ').filter(Boolean), [savedSearch]);
  const filtering = activeTab === 'routes' && searchTerms.length > 0;
  const visibleSavedRivers = useMemo(() => !filtering ? savedRivers : searchIndex
    .filter(({ text }) => searchTerms.every(term => text.includes(term)))
    .map(({ record }) => record), [filtering, savedRivers, searchIndex, searchTerms]);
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
    { key: 'paddle', title: 'Paddle today', subtitle: 'Saved routes with a current Paddle call.', data: visibleGroups.paddle },
    { key: 'watch', title: 'Watch closely', subtitle: 'Saved routes that need a closer look.', data: visibleGroups.watch },
    { key: 'unavailable', title: 'Call unavailable', subtitle: 'Saved routes that need current evidence before PaddleToday can make a call.', data: visibleGroups.unavailable },
    { key: 'skip', title: 'Skip today', subtitle: 'Saved routes to recheck later.', data: visibleGroups.skip },
  ].filter(section => section.data.length > 0);

  const routesList = <SectionList
    keyboardShouldPersistTaps="handled"
    style={styles.screen}
    sections={routeSections}
    keyExtractor={river => river.river.slug}
    refreshControl={<RefreshControl refreshing={summaryQuery.isFetching} onRefresh={() => void summaryQuery.refetch()} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surfaceStrong} />}
    contentContainerStyle={[
      styles.content,
      { paddingTop: spacing.md + insets.top, paddingBottom: spacing.xl + bottomContentInset + (showComparisonBar && Platform.OS !== 'android' ? comparisonBarHeight : 0) },
    ]}
    ListHeaderComponent={<View style={styles.routesListHeader}>
      <AlertPreferencesNotice />
      <AppRefreshNotice label={hasLoadError ? 'Route details could not be refreshed.' : 'Your saved-route list is still available.'}
        isError={summaryQuery.isError} isStale={summaryQuery.data?.snapshotStatus === 'stale'} retrying={summaryQuery.isFetching}
        dataUpdatedAt={summaryQuery.dataUpdatedAt} onRetry={() => void summaryQuery.refetch()} />
      <Text accessibilityRole="header" style={styles.title}>Saved routes</Text>
      <Text style={styles.subtitle}>A status board for rivers you check often.</Text>
      <SavedTabs activeTab={activeTab} onChange={setActiveTab} />
      {(savedRivers.length > 1 || savedSearch.length > 0) ? <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={22} color={colors.textMuted} accessible={false} />
        <TextInput ref={searchInput} style={styles.searchInput} accessibilityLabel="Search saved routes" placeholder="River, reach, area, or note"
          placeholderTextColor={colors.textMuted} value={savedSearch} onChangeText={setSavedSearch}
          autoCorrect={false} autoCapitalize="none" returnKeyType="search" onSubmitEditing={() => Keyboard.dismiss()} />
        {savedSearch ? <Pressable accessibilityRole="button" accessibilityLabel="Clear saved route search" style={styles.searchClear}
          onPress={() => { setSavedSearch(''); searchInput.current?.focus(); }}><MaterialCommunityIcons name="close" size={20} color={colors.textMuted} /></Pressable> : null}
      </View> : null}
      {filtering ? <Text accessibilityLiveRegion="polite" style={styles.compareHelp}>Showing {visibleSavedRivers.length} of {savedRivers.length} saved routes.</Text> : null}
      {filtering && savedRivers.length > 0 && visibleSavedRivers.length === 0 ? <SectionCard title="No saved routes match" subtitle="Try a river name, reach, area, or words from your personal notes.">
        <AppButton label="Show all saved routes" variant="secondary" onPress={() => { setSavedSearch(''); Keyboard.dismiss(); }} />
      </SectionCard> : null}
      {savedSummaries.length >= 2 && !comparisonMode ? <Pressable ref={compareStart} accessibilityRole="button" accessibilityLabel="Compare saved routes" style={styles.compareStart} onPress={() => setComparisonMode(true)}>
        <MaterialCommunityIcons name="compare-horizontal" accessible={false} size={20} color={colors.accentDeep} /><Text style={styles.compareStartText}>Compare saved routes</Text>
      </Pressable> : null}
      {savedRivers.length > 0 && !filtering ? <View style={styles.savedOverview}>
        <OverviewTile icon="bookmark-check-outline" label="Saved" value={String(savedRivers.length)} />
        <OverviewTile icon="bell-ring-outline" label="Alerts" value={alertsHydrated && !alertsLoadError ? `${savedAlertCount}/${savedRivers.length}` : 'Unknown'} />
        <OverviewTile icon="waves" label="Current calls" value={`${savedGroups.paddle.length + savedGroups.watch.length + savedGroups.skip.length}/${savedRivers.length}`} />
      </View> : null}
      {savedRivers.length === 0 && !hasLoadError ? <View style={styles.emptyPanel}>
        <View style={styles.emptyIcon}><MaterialCommunityIcons name="bookmark-outline" color={colors.accent} size={26} /></View>
        <Text style={styles.emptyTitle}>No saved routes yet</Text><Text style={styles.emptyBody}>Save repeat routes here, then turn on alerts for the conditions you care about.</Text>
        <View style={styles.emptyActions}><Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => router.push('/')}><Text style={styles.primaryButtonText}>Find today's picks</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={() => router.push('/explore')}><Text style={styles.secondaryButtonText}>Open map</Text></Pressable></View>
      </View> : null}
      {routeSections.length > 0 ? <View style={styles.statusBoard}>
        <StatusTile label="Paddle" value={visibleGroups.paddle.length} tone={styles.statusPaddle} /><StatusTile label="Watch" value={visibleGroups.watch.length} tone={styles.statusWatch} />
        <StatusTile label="No call" value={visibleGroups.unavailable.length} tone={styles.statusUnavailable} /><StatusTile label="Skip" value={visibleGroups.skip.length} tone={styles.statusSkip} />
      </View> : null}
    </View>}
    renderSectionHeader={({ section }) => <View style={styles.virtualSectionHeader}><Text accessibilityRole="header" style={styles.virtualSectionTitle}>{section.title}</Text><Text style={styles.subtitle}>{section.subtitle}</Text></View>}
    renderItem={({ item, index }) => <MotionReveal reducedMotion={reducedMotion} index={index}><SavedRouteListItem comparison={compareSelection} river={item} changes={changes} savedRivers={savedRivers}
      onEditNotes={setNotesRiver} isSaved={isSaved} onToggleSaved={toggleSavedRiver}
      onOpen={slug => router.push({ pathname: '/river/[slug]', params: { slug } })} /></MotionReveal>}
    ListFooterComponent={<View style={styles.routesListFooter}>
      {isFocused && savedRivers.length > 0 && !filtering && !comparisonMode ? <AccountBackupInvitation returnTo="/saved?tab=routes" /> : null}
      <RecentRoutes onOpen={slug => router.push({ pathname: '/river/[slug]', params: { slug } })} />
      {visibleSavedRivers.some(route => !riverLookup.has(route.slug)) ? <SectionCard
        title={summaryQuery.isPending ? 'Checking saved routes' : 'Saved routes without a call'}
        subtitle={summaryQuery.isPending ? 'Your list is ready while current calls load.' : 'Still saved. You can open route details or try refreshing the calls.'}
      ><View style={styles.list}>{visibleSavedRivers.filter(river => !riverLookup.has(river.slug)).map(river => <View key={river.slug} style={styles.savedFallbackCard}>
        <View style={styles.savedFallbackCopy}><Pressable accessibilityRole="link" accessibilityLabel={`Open ${river.name}: ${river.reach}`} onPress={() => router.push({ pathname: '/river/[slug]', params: { slug: river.slug } })}>
          <Text style={styles.savedFallbackName}>{river.name}</Text><Text style={styles.savedFallbackReach}>{river.reach}</Text></Pressable>
          <Text style={styles.savedFallbackNote}>{summaryQuery.isPending ? 'Loading current call…' : 'Current call unavailable.'}</Text>
          <SavedRouteNotes river={river} onEdit={setNotesRiver} /><SaveToggleButton routeSlug={river.slug} routeLabel={`${river.name}: ${river.reach}`} saved onPress={() => void toggleSavedRiver(river)} />
        </View></View>)}</View></SectionCard> : null}
      {notesRiver ? <SavedRouteNotesEditor key={notesRiver.slug} river={notesRiver} onClose={() => setNotesRiver(null)} /> : null}
    </View>}
  />;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
    {activeTab === 'routes' ? routesList : <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.screen}
      refreshControl={<RefreshControl refreshing={summaryQuery.isFetching} onRefresh={() => void summaryQuery.refetch()} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surfaceStrong} />}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: spacing.md + insets.top,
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
      <Text accessibilityRole="header" style={styles.title}>{activeTab === 'trips' ? 'Offline' : 'Alerts'}</Text>
      <Text style={styles.subtitle}>
        {activeTab === 'trips' ? 'Route packets and preparation drafts saved on this device.' : 'Condition alerts for routes and nearby paddling.'}
      </Text>
      <SavedTabs activeTab={activeTab} onChange={setActiveTab} />
      {activeTab === 'trips' ? <SavedOfflineTrips /> : null}
      {activeTab === 'trips' ? <SavedTripDrafts routeNames={Object.fromEntries([...savedRivers.map(river => [river.slug, river.name]), ...rivers.map(river => [river.river.slug, river.river.name])])}
        onResume={record => router.push({ pathname: '/river/[slug]', params: { slug: record.target.routeSlug,
          putin: record.target.putInId ?? '', takeout: record.target.takeOutId ?? '', prepare: Date.now().toString() } })} /> : null}
      {activeTab === 'trips' ? <SectionCard title="My trips" subtitle="Find your trip plans and paddle logs.">
        <AppButton label="Open My trips" variant="secondary" onPress={() => router.push('/trips')} />
      </SectionCard> : null}
      {activeTab === 'alerts' ? <SectionCard title="Nearby alerts and delivery" subtitle="Manage area-wide Today and Weekend updates, planning location, and device notification settings.">
        <AppButton label="Open notification settings" variant="secondary" icon="bell-outline" onPress={() => router.push('/notifications')} />
      </SectionCard> : null}
      {activeTab === 'alerts' && alertSummaries.length > 0 ? (
        <SectionCard
          title="Condition alerts"
          subtitle="Alert choices recorded on this device. Good and Strong are separate phone alerts; you can enable either or both."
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
          <Text accessibilityLiveRegion="polite" style={styles.alertStatus}>{alertStatus}</Text>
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
        title="No route alerts recorded" subtitle="Open a route to choose Good or Strong alerts. Nearby alerts are managed separately above.">
        <AppButton label="Browse routes for alerts" variant="secondary" onPress={() => router.push('/explore')} />
      </SectionCard> : null}

      {notesRiver ? <SavedRouteNotesEditor key={notesRiver.slug} river={notesRiver} onClose={() => setNotesRiver(null)} /> : null}
    </ScrollView>}
    {showComparisonBar ? <View style={styles.comparisonBar} ref={routeSelectionRef} testID="saved-route-selection" tabIndex={Platform.OS === 'web' ? -1 : undefined} onLayout={event => setComparisonBarHeight(event.nativeEvent.layout.height)}>
      <Text accessibilityLiveRegion="polite" style={styles.compareHelp}>{comparedRoutes.length} of {ROUTE_COMPARISON_LIMIT} selected. {savedSummaries.length < 2 ? 'Two saved routes with details are needed.' : comparedRoutes.length < 2 ? 'Select at least two saved routes.' : 'Ready to compare.'}</Text>
      {comparisonActions.toolbar}
    </View> : null}
    <RouteComparisonSheet selectionRef={routeSelectionRef} visible={comparisonVisible} routes={comparedRoutes} location={location}
      isStale={summaryQuery.data?.snapshotStatus === 'stale'} onClose={() => setComparisonVisible(false)}
      onRemove={slug => setComparedSlugs(current => current.filter(value => value !== slug))}
      onOpen={route => { setComparisonVisible(false); router.push({ pathname: '/river/[slug]', params: { slug: route.river.slug } }); }} />
    </KeyboardAvoidingView>
  );
}

function OverviewTile({ icon, label, value }: { icon: string; label: string; value: string }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.overviewTile} accessible accessibilityLabel={`${label}: ${value}`}>
      <MaterialCommunityIcons name={icon as never} color={colors.accent} size={18} />
      <View style={styles.overviewCopy}>
        <Text style={styles.overviewLabel}>{label}</Text>
        <Text style={styles.overviewValue}>{value}</Text>
      </View>
    </View>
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
      <MaterialCommunityIcons name={icon as never} color={active ? colors.onAccent : colors.accent} size={18} />
      <Text style={[styles.tabButtonText, active ? styles.tabButtonTextActive : null]}>{label}</Text>
    </Pressable>
  );
}

function StatusTile({ label, value, tone }: { label: string; value: number; tone: object }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.statusTile, tone]}>
      <Text style={styles.statusValue}>{value}</Text>
      <Text style={styles.statusLabel}>{label}</Text>
    </View>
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
          {summary || (preferencesReady ? 'No alert set' : 'Saved alert choice unavailable')}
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
                {pending ? '...' : `${alertThresholdLabel(threshold)}${selected ? ' · On' : ''}`}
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
  onOpen: (slug: string) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const savedRiver = savedRivers.find((item) => item.slug === river.river.slug);
  return (
    <View style={styles.virtualRouteItem}>
      <RiverCard
        river={river}
        changes={changes[river.river.slug]}
        showPhoto
        saved={isSaved(river.river.slug)}
        onToggleSaved={() => void onToggleSaved({ slug: river.river.slug, riverId: river.river.riverId, name: river.river.name, reach: river.river.reach })}
        onPress={() => onOpen(river.river.slug)}
        segmentLabel={formatRouteSegmentLabel(routeSegmentSummary(river.river), null)}
      />
      {comparison ? <SavedCompareChoice river={river} comparison={comparison} /> : null}
      {savedRiver ? <SavedRouteNotes river={savedRiver} onEdit={onEditNotes} /> : null}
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
      <Text style={styles.compareStartText}>{selected ? 'In comparison' : 'Compare this route'}</Text>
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
  searchBox: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingLeft: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong, gap: spacing.xs },
  searchInput: { flex: 1, minWidth: 0, minHeight: 48, color: colors.text, fontSize: 15, paddingVertical: spacing.sm, paddingRight: spacing.sm },
  searchClear: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  compareStart: { minHeight: 44, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surfaceStrong, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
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
  routesListHeader: { gap: spacing.md },
  routesListFooter: { gap: spacing.md, paddingTop: spacing.md },
  virtualSectionHeader: { paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border },
  virtualSectionTitle: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '800' },
  virtualRouteItem: { gap: spacing.xs, paddingBottom: spacing.md },
  title: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  savedOverview: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  overviewTile: {
    flexGrow: 1,
    flexBasis: '31%',
    minWidth: 96,
    minHeight: 58,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  overviewCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  overviewLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  overviewValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  tabs: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: 4,
    flexDirection: 'row',
    gap: 4,
  },
  tabButton: {
    flex: 1,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  tabButtonActive: {
    backgroundColor: colors.accent,
  },
  tabButtonText: {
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
  statusBoard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  statusTile: {
    flexGrow: 1,
    flexBasis: '20%',
    minWidth: 60,
    alignItems: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  statusPaddle: {
    backgroundColor: colors.strongSoft,
  },
  statusWatch: {
    backgroundColor: colors.fairSoft,
  },
  statusUnavailable: {
    backgroundColor: colors.canvasMuted,
  },
  statusSkip: {
    backgroundColor: colors.noGoSoft,
  },
  statusValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
  },
  statusLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '900',
    textAlign: 'center',
  },
  alertRouteList: {
    gap: spacing.sm,
  },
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
