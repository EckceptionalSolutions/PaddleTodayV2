import { BoardTopInset, useBoardTopInset } from '../components/board-top-inset';
import { discardSharedTrip, readSharedTrip } from '../lib/shared-trip-entry';
import { useEffect, useLayoutEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Alert, AppState, BackHandler, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, TextInput, View } from 'react-native';
import { BoardText as Text } from '../components/board-text';
import { useHeaderHeight } from '@react-navigation/elements';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useIsFocused, useNavigation, usePreventRemove } from '@react-navigation/native';
import { SavedTripDrafts } from '../components/saved-trip-drafts';
import { SavedOfflineTrips } from '../components/offline-trip-actions';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { createTripsClient, TripApiError, tripJoinFailure, type PendingTripWork } from '@paddletoday/api-client';
import { newTripPlan, tripPlan, historicalWaterSuggestion, normalizeSearchText, createTripSearch, type Trip, type TripPlan, type PaddleLogInput, type TripCommand, type RiverSummaryApiItem, type ShuttleVehicle, type TripRoute } from '@paddletoday/api-contract';
import { saveEditorPlan } from '../lib/trip-editor-save';
import { captureTripSession, tripSession, syncTrips, subscribeTripSession, TRIP_RETURN_KEY } from '../lib/trip-session';
import { resolveApiBaseUrl, resolveWebUrl } from '../lib/api-base-url';
import { boardGreen, BoardHeader } from '../components/board-design';
import { AppButton } from '../components/app-button';
import { SectionCard } from '../components/section-card';
import { spacing } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { apiClient } from '../api/client';
import { tripDeviceStorage } from '../lib/trip-device-storage';
import { useRouteSearch } from '../api/route-search';
import { useRiverCatalogQuery } from '../api/queries';
import { RouteSearchModal } from '../components/route-search-modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { androidBottomInset } from '../lib/safe-area';
import { nextTripMidnight } from '../lib/trip-calendar-clock';
import { recordingStart } from '../lib/recording-display';
import { observePaddleTracking } from '../lib/paddle-tracking-monitor';
import { clearPaddleTrackingSession, finishPaddleTracking, pausePaddleTracking, readPaddleTrackingSession, resumePaddleTracking, startPaddleTracking, type PaddleTrackingSession } from '../lib/paddle-tracking';
import { PrivatePaddlePhoto as PrivatePhoto } from '../components/private-paddle-photo';
import { TripRoutePicker } from '../components/trip-route-picker';
import { passengerCapacity, shuttlePlan } from '../lib/shuttle-plan';
import { TripSyncRecoveryCard } from '../components/trip-sync-recovery-card';
import { TripOverview, TripScreenHeader, TripFact, rsvpLabel, type TripPanel } from '../components/trip-overview';
import { NextPaddleCard, PlanPaddleCard } from '../components/next-paddle-card';
import { historyRows, journalTotals, upcomingTripRows, tripLibraryKey, tripUpdateLabel, type TripLibraryRow } from '../lib/trip-library-rows';
import { indexPaddleLogs, nextDatedTrip, paddleLogSchedule } from '../lib/trip-dashboard';
import { editorDraftKey, restoreEditorDraft, scheduleEditorDraft, type EditorRestore } from '../lib/trip-editor-autosave';
import { isRecordingDraft, type EditorDraft, type LogMode } from '../lib/trip-editor-draft';
import { tripTitleForRoute, titleFollowsRoute } from '../lib/trip-title';
import { tripSyncRecovery } from '../lib/trip-sync-recovery';
import { createStyles } from './styles';
import { PaddleRecap } from './paddle-recap';
import { SharingCard } from './sharing-card';
import { isActivePlan, tripAction, tripPhase } from '../lib/trip-presentation';
import { LibraryTools, TripMenu, type MenuAction } from './library-tools';
import { JournalSummary, TripTabs, TripRow, PaddleLogCard, TripsEmptyState } from './library-cards';
import { confirmDiscard, RecordingControls } from './recording-controls';
import { InvitationCard } from './invitation-card';
import { PlanRoute } from './plan-route';
import { PlanFields, type PlanSection } from './plan-fields';
import { Field, ScheduleField } from './editor-fields';
import { planIssue } from './validate-plan';

// The web account screen hands off to the website even in native guest-only builds.
const canSignIn = Platform.OS === 'web' || process.env.EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED === '1';

const emptyWater = () => ({ gaugeId: '', gaugeName: '', value: '', unit: '', measuredAt: '', source: '', note: '' });
export function TripWorkspace({ params }: { params: { id?: string; invite?: string; shared?: string } }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const topInset = useBoardTopInset();
  const headerHeight = useHeaderHeight();
  const navigation = useNavigation();
  const stackScreen = navigation.getState()?.type === 'stack';
  const bottomContentInset = androidBottomInset(insets.bottom, 40);
  const [syncFailed, setSyncFailed] = useState(false);
  const [repo, setRepo] = useState(tripSession());
  const [, refresh] = useState(0);
  const [selected, setSelected] = useState(params.id || '');
  const [invitation, setInvitation] = useState(params.invite || '');
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [earlierExpanded, setEarlierExpanded] = useState(false);
  const [editing, setEditing] = useState<TripPlan | null>(null), [editId, setEditId] = useState('');
  const [planSection, setPlanSection] = useState<PlanSection | null>(null);
  const [choosingRoute, setChoosingRoute] = useState<'plan' | 'record' | null>(null);
  const [showPlanError, setShowPlanError] = useState(false);
  const editingBaseline = useRef<TripPlan | undefined>(undefined);
  const [log, setLog] = useState<PaddleLogInput | null>(null), [logId, setLogId] = useState('');
  const [waterDetailsOpen, setWaterDetailsOpen] = useState(false);
  const [logMode, setLogMode] = useState<LogMode>('edit');
  const [logTimeDetailsOpen, setLogTimeDetailsOpen] = useState(false);
  const [recapDetailsOpen, setRecapDetailsOpen] = useState(false);
  const [tracking, setTracking] = useState<PaddleTrackingSession | null>(null);
  const [calendarNow, setCalendarNow] = useState(Date.now);
  const logRevision = useRef(0);
  const [routeSearchOpen, setRouteSearchOpen] = useState(false), [routeQuery, setRouteQuery] = useState('');
  const [routePickerKey, setRoutePickerKey] = useState(0);
  const [routePickerCustom, setRoutePickerCustom] = useState(false);
  const [panel, setPanel] = useState<TripPanel | null>(null);
  const [viewLogId, setViewLogId] = useState('');
  const [editor, setEditor] = useState<EditorRestore | null>(null);
  const editorStatus = editor?.owner === repo ? editor.status : 'loading';
  const draft = editor?.owner === repo ? editor.draft : null;
  function setDraft(value: EditorDraft | null) {
    setEditor({ owner: repo, status: 'ready', draft: value });
  }
  const scrollRef = useRef<ScrollView>(null);
  const listRef = useRef<FlatList<TripLibraryRow>>(null);
  function scrollToTop(animated: boolean) {
    scrollRef.current?.scrollTo({ y: 0, animated });
    listRef.current?.scrollToOffset({ offset: 0, animated });
  }
  const [search, setSearch] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<TextInput>(null);
  const [shareLink, setShareLink] = useState(''), [recover, setRecover] = useState<PendingTripWork | null>(null);
  const [capacity, setCapacity] = useState('0');
  const [vehicle, setVehicle] = useState({ label: '', meeting: '', time: '', parkedAt: '', note: '' });
  const [vehicleEdit, setVehicleEdit] = useState<{ vehicle: ShuttleVehicle; revision: number } | null>(null);
  const [vehicleFormOpen, setVehicleFormOpen] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [invitePreview, setInvitePreview] = useState<{ title: string; date: string; route: TripRoute } | null>(null);
  const [inviteError, setInviteError] = useState<'offline' | 'unavailable' | null>(null);
  const [joinError, setJoinError] = useState('');
  const [inviteAttempt, setInviteAttempt] = useState(0);
  const editorStorageKey = editorDraftKey(repo);
  const ownsEditor = captureTripSession(repo);
  const pendingSave = useRef<{ flush: () => void; cancel: () => void } | null>(null);
  const isFocused = useIsFocused();
  const routeSearch = useRouteSearch(isFocused && routeSearchOpen, routeQuery, 'trips');
  const state = repo?.getSnapshot(), trip = state?.trips[selected];
  const savedLog = state?.logs[viewLogId];
  const { paddleLogs, latestByTrip } = useMemo(() => indexPaddleLogs(state?.logs), [state?.logs]);
  const tripRecap = trip ? latestByTrip.get(trip.id) : undefined;
  const screenKey = choosingRoute ? 'choose-route' : editing ? `edit:${editId}` : log && tracking ? 'tracking' : log ? `recap-edit:${logId}:${logMode}` : viewLogId ? `recap:${viewLogId}` : `${selected}:${panel || ''}:${vehicleFormOpen}`;
  useEffect(() => { scrollToTop(false); }, [screenKey, tab]);
  useEffect(() => observePaddleTracking(next => {
    setTracking(next?.ownerUid === repo?.uid ? next : null);
  }), [repo?.uid, isFocused, tracking?.status]);
  useEffect(() => {
    if (!isFocused) return;
    const zones = Object.values(state?.trips ?? {}).filter(trip => trip.status === 'planned' && trip.date).map(trip => trip.timeZone);
    let timer: ReturnType<typeof setTimeout> | undefined;
    function updateCalendar() {
      clearTimeout(timer);
      const now = new Date();
      setCalendarNow(now.getTime());
      const midnight = nextTripMidnight(zones, now);
      if (midnight !== undefined) timer = setTimeout(updateCalendar, Math.max(0, midnight - Date.now()));
    }
    updateCalendar();
    const listener = AppState.addEventListener('change', next => {
      if (next === 'active') updateCalendar();
      else clearTimeout(timer);
    });
    return () => { clearTimeout(timer); listener.remove(); };
  }, [isFocused, state?.trips]);
  useEffect(() => subscribeTripSession(() => {
    const nextRepo = tripSession();
    setSyncFailed(false);
    setJoinError('');
    void readPaddleTrackingSession().then(session => {
      if (session && session.ownerUid !== nextRepo?.uid && session.status === 'recording') void pausePaddleTracking();
    });
    setChoosingRoute(null); setRouteSearchOpen(false); setEditing(null); setLog(null); setEditor(null); setViewLogId(''); setPanel(null); setRecover(null); setVehicleEdit(null); setVehicleFormOpen(false); setShareLink(''); setRepo(nextRepo);
  }), []);
  useEffect(() => repo?.subscribe(() => refresh(n => n + 1)), [repo]);
  useEffect(() => {
    if (editorStatus !== 'loading') return;
    let active = true;
    void restoreEditorDraft(repo).then(result => {
      if (active) setEditor(result);
    });
    return () => { active = false; };
  }, [repo, editorStatus]);
  // Save the last committed edit before a background transition, link
  // replacement or unmount can interrupt the normal typing debounce.
  useLayoutEffect(() => {
    const listener = AppState.addEventListener('change', next => {
      if (next !== 'active') pendingSave.current?.flush();
    });
    return () => { listener.remove(); pendingSave.current?.flush(); };
  }, []);
  useLayoutEffect(() => {
    pendingSave.current?.cancel();
    pendingSave.current = null;
    if (editorStatus !== 'ready' || (!editing && !log)) return;
    const value = { editing, editId, baseline: editingBaseline.current, log, logId, logRevision: logRevision.current, logMode };
    pendingSave.current = scheduleEditorDraft(repo, value, () =>
      setMessage('Could not save this editor on the device. Keep the screen open and try Save again.'));
    if (AppState.currentState === 'background' || AppState.currentState === 'inactive') pendingSave.current.flush();
  }, [repo, editorStorageKey, editorStatus, editing, editId, log, logId, logMode]);
  useEffect(() => { if (params.id) setSelected(params.id); if (params.invite) setInvitation(params.invite); }, [params.id, params.invite]);
  useEffect(() => {
    setInvitePreview(null);
    setInviteError(null);
    setJoinError('');
    if (!invitation || !params.id || !isFocused) return;
    let active = true;
    const client = createTripsClient(resolveApiBaseUrl(), async () => '');
    void client.invitation(params.id, invitation).then(({ invitation: preview }) => {
      if (!active) return;
      if (!preview?.route?.name || typeof preview.title !== 'string') throw new Error('Invalid preview');
      setInvitePreview(preview);
    }).catch(error => {
      if (!active) return;
      const unavailable = error instanceof TripApiError && [400, 403, 404, 410].includes(error.status);
      if (unavailable && params.shared) void discardSharedTrip(params.shared);
      setInviteError(unavailable ? 'unavailable' : 'offline');
    });
    return () => { active = false; };
  }, [invitation, params.id, params.shared, inviteAttempt, isFocused]);
  const editingPlan = !!editing;
  const editingLog = !!log;
  useEffect(() => { if (!editingPlan) setShowPlanError(false); }, [editingPlan]);
  const sync = useCallback(async () => {
    if (!repo || AppState.currentState !== 'active') return;
    try {
      if (tripSession() !== repo) return;
      await syncTrips(repo.uid);
      if (tripSession() !== repo) return;
      setSyncFailed(false);
      if (!editingPlan && !editingLog) setMessage(vehicleEdit ? 'Your open editor has not been saved to your trips yet.' : '');
    }
    catch (e) {
      if (tripSession() !== repo) return;
      setSyncFailed(true);
      setMessage(e instanceof Error ? e.message : 'Changes are saved on this device.');
    }
  }, [repo, editingPlan, editingLog, vehicleEdit]);
  useFocusEffect(useCallback(() => {
    void sync();
    const subscription = AppState.addEventListener('change', s => { if (s === 'active') void sync(); });
    return () => { subscription.remove(); };
  }, [sync]));
  const running = useRef(false);
  const run = (action: () => Promise<void>) => {
    if (busy || running.current) return;
    running.current = true;
    setBusy(true); void action().catch(e => { setMessage(e instanceof Error ? e.message : 'Could not complete this action.'); scrollToTop(true); }).finally(() => { running.current = false; setBusy(false); });
  };
  const command = async (c: TripCommand) => { if (!repo) return; setMessage(''); await repo.command(selected, c); await sync(); };
  function confirm(title: string, action: () => Promise<void>) { Alert.alert(title, undefined, [{ text: 'Keep', style: 'cancel' }, { text: 'Continue', style: 'destructive', onPress: () => run(action) }]); }
  const signInTarget = params.shared ? '/trips?shared=' + params.shared : '/trips?' + (selected ? 'id=' + selected : '');
  async function signIn() {
    await AsyncStorage.setItem(TRIP_RETURN_KEY, signInTarget);
    router.push('/account');
  }
  function resumeDraft() {
    if (!draft || !ownsEditor()) return;
    setMessage('');
    setEditing(draft.editing); setEditId(draft.editId || ''); editingBaseline.current = draft.baseline;
    setLog(draft.editing ? null : draft.log); setLogId(draft.logId || ''); logRevision.current = draft.logRevision ?? 0;
    setLogMode(draft.logMode || 'edit'); setChoosingRoute(null); setLogTimeDetailsOpen(false); setRecapDetailsOpen(false);
    setPlanSection(null); setWaterDetailsOpen(false); setDraft(null); setPanel(null); setRoutePickerCustom(false); setRoutePickerKey(n => n + 1);
    if (draft.editId) setSelected(draft.editId);
  }
  function canOpenEditor() {
    if (!ownsEditor()) return false;
    if (editorStatus === 'ready') return true;
    if (editorStatus === 'loading') setMessage('Loading your saved draft. Try again in a moment.');
    scrollToTop(true);
    return false;
  }
  function withDraftGuard(action: () => void) {
    if (!canOpenEditor()) return;
    if (!draft) { setMessage(''); action(); return; }
    Alert.alert('You have an unfinished draft', 'Resume it, or replace it with this new edit. Your saved trips won’t change.', [
      { text: 'Keep draft', style: 'cancel' }, { text: 'Resume draft', onPress: resumeDraft },
      { text: 'Replace draft', style: 'destructive', onPress: () => { if (ownsEditor()) { setDraft(null); setMessage(''); action(); } } },
    ]);
  }
  async function closeEditor() {
    if (!ownsEditor()) return;
    const value = { editing, editId, baseline: editingBaseline.current, log, logId, logRevision: logRevision.current, logMode };
    pendingSave.current?.cancel();
    await tripDeviceStorage.setItem(editorStorageKey, JSON.stringify(value));
    if (!ownsEditor()) return;
    setDraft(value); setChoosingRoute(null); setEditing(null); setLog(null); setRouteSearchOpen(false);
    setMessage(tracking ? '' : 'Draft saved on this device.');
  }
  async function clearEditorDraft() {
    if (!ownsEditor()) return;
    pendingSave.current?.cancel();
    await tripDeviceStorage.removeItem(editorStorageKey);
    if (!ownsEditor()) return;
    setDraft(null); setMessage('');
  }
  function back() {
    if (busy) return;
    if (choosingRoute) { setChoosingRoute(null); return; }
    if (editing || log) { run(closeEditor); return; }
    if (vehicleFormOpen) { setVehicleFormOpen(false); setVehicleEdit(null); return; }
    if (panel) { setPanel(null); return; }
    if (viewLogId) { setViewLogId(''); return; }
    setSelected('');
    setShareLink('');
    if (params.shared) {
      // Leaving the invitation also ends its return target. A new guest
      // editor belongs to My trips, independent of this expiring handle.
      setInvitation('');
      router.setParams({ id: undefined, shared: undefined });
      void discardSharedTrip(params.shared);
    } else router.setParams({ id: undefined });
  }
  usePreventRemove(Boolean(editing || log), ({ data }) => {
    if (busy) return;
    run(async () => { await closeEditor(); if (ownsEditor()) navigation.dispatch(data.action); });
  });
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!choosingRoute && !editing && !log && !selected && !viewLogId && !panel) return false;
      back(); return true;
    });
    return () => subscription.remove();
  }, [editing, log, selected, viewLogId, panel, busy, vehicleFormOpen, repo, logMode, choosingRoute]));
  function editTrip() {
    if (!trip) return;
    if (tracking) { setMessage('Finish your current recording before editing another trip.'); return; }
    withDraftGuard(() => { editingBaseline.current = tripPlan(trip); setEditing(tripPlan(trip)); setEditId(trip.id); setChoosingRoute(null); setLog(null); setPanel(null); setPlanSection(null); setRoutePickerCustom(false); setRoutePickerKey(n => n + 1); });
  }
  function editRecap() {
    if (!savedLog) return;
    if (tracking) { openTrackingRecap(); return; }
    withDraftGuard(() => { logRevision.current = savedLog.revision; setLog(savedLog); setLogId(savedLog.id); setLogMode('edit'); setLogTimeDetailsOpen(false); setRecapDetailsOpen(false); setEditing(null); setWaterDetailsOpen(false); setRoutePickerCustom(false); setRoutePickerKey(n => n + 1); });
  }
  function startLog(t?: Trip, mode: 'record' | 'past' = 'past', route?: TripRoute) {
    if (tracking) { openTrackingRecap(); return; }
    if (mode === 'record' && !t && !route) {
      if (canOpenEditor()) { setMessage(''); setChoosingRoute('record'); }
      return;
    }
    withDraftGuard(() => {
      setChoosingRoute(null);
      const existing = mode !== 'record' && t ? latestByTrip.get(t.id) : undefined;
      logRevision.current = existing?.revision ?? 0;
      setLogId(existing?.id || '');
      setLogMode(existing ? 'edit' : mode); setLogTimeDetailsOpen(false); setRecapDetailsOpen(false); setWaterDetailsOpen(false);
      const timeZone = t?.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
      const schedule = paddleLogSchedule(t, mode, timeZone);
      setLog(existing || { sourceTripId: t?.id || null, route: t ? tripPlan(t).route : route ?? newTripPlan().route, ...schedule, timeZone, notes: '', paddleAgain: '', water: [] });
      setEditing(null); setPanel(null); setRoutePickerCustom(false); setRoutePickerKey(n => n + 1);
    });
  }
  function startPlanning(route?: TripPlan['route'], picker?: 'search' | 'custom') {
    if (tracking) { setMessage('Finish your current recording before planning another trip.'); return; }
    // Browsing is not an edit. Wait for a choice before creating or replacing a draft.
    if (!route && !picker) { if (canOpenEditor()) { setMessage(''); setChoosingRoute('plan'); } return; }
    if (picker === 'search') { setRouteQuery(''); setRouteSearchOpen(true); return; }
    withDraftGuard(() => {
      editingBaseline.current = undefined;
      setEditing({ ...newTripPlan(route), title: tripTitleForRoute(route?.name || '') });
      setEditId(''); setChoosingRoute(null); setLog(null); setPanel(null); setPlanSection(null);
      setRoutePickerCustom(picker === 'custom');
      setRoutePickerKey(n => n + 1);
    });
  }
  function selectEditorRoute(route?: TripRoute) {
    if (choosingRoute === 'record' && !log) {
      startLog(undefined, 'record', route ?? newTripPlan().route);
      return;
    }
    if (log) {
      const next = route ?? newTripPlan().route;
      const changedRoute = next.slug !== log.route.slug || (!next.slug && next.name !== log.route.name);
      const unlink = logMode === 'record' && changedRoute;
      setLog({ ...log, route: next, ...(unlink ? { sourceTripId: null, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone } : {}) });
      setRoutePickerCustom(!next.slug);
      setRoutePickerKey(n => n + 1);
      setChoosingRoute(null);
      return;
    }
    setChoosingRoute(null);
    if (!editing) { startPlanning(route, route ? undefined : 'custom'); return; }
    updateEditingRoute(route || newTripPlan().route);
    setRoutePickerKey(n => n + 1);
  }
  function chooseRoute(item: RiverSummaryApiItem) {
    clearRouteValidation();
    const river = item.river;
    const routeName = river.reach && normalizeSearchText(river.reach) !== normalizeSearchText(river.name)
      ? `${river.name} · ${river.reach}` : river.name;
    const selectedRoute = {
      slug: river.slug, name: routeName,
      putInId: river.putIn?.id || '', putInName: river.putIn?.name || '',
      takeOutId: river.takeOut?.id || '', takeOutName: river.takeOut?.name || '',
    };
    setRouteSearchOpen(false); setRouteQuery('');
    selectEditorRoute(selectedRoute);
  }
  function updateEditingRoute(route: TripPlan['route']) {
    clearRouteValidation();
    setEditing(current => {
      if (!current) return current;
      return { ...current, title: titleFollowsRoute(current.title, current.route.name) ? tripTitleForRoute(route.name) : current.title, route };
    });
  }
  function clearRouteValidation() {
    setMessage(current => ['Choose an app route or enter a custom route name.', 'Choose a river or enter a custom location first.'].includes(current) ? '' : current);
  }
  async function startRecording() {
    if (!repo) throw new Error('Sign in to save a private GPS track with your paddle recap.');
    if (tracking) throw new Error('Finish the current GPS recording before starting another.');
    if (!log?.route.name.trim()) throw new Error('Choose a river or enter a custom location first.');
    const session = await startPaddleTracking(log.route, log.sourceTripId, repo.uid, logId || undefined);
    setTracking(session); setLogId(session.logId);
    setLog({ ...log, ...recordingStart(session.startedAt, log.timeZone) });
    setMessage('');
  }
  async function pauseRecording() { setTracking(await pausePaddleTracking()); setMessage(''); }
  async function resumeRecording() { setTracking(await resumePaddleTracking()); setMessage(''); }
  async function discardRecording() {
    await clearPaddleTrackingSession(); setTracking(null);
    setMessage('Unsaved GPS track discarded. Your existing paddle recaps are unchanged.');
  }
  async function finishRecording() {
    if (!ownsEditor()) return;
    const finished = await finishPaddleTracking();
    if (!finished?.track) throw new Error('The saved recording could not be recovered. Keep the screen open and try again.');
    if (!repo || repo.uid !== finished.ownerUid) throw new Error('Sign in to the account that started this private GPS track to save the recap.');
    if (!ownsEditor()) return;
    setTracking(finished);
    // Stop GPS immediately. The finished track is durable, so saving the recap
    // can wait until its notes have been recovered.
    if (editorStatus !== 'ready') {
      setMessage('Recording stopped. Your track is on this device. Check your draft, then tap Save paddle.');
      return;
    }
    const matchingDraft = draft && isRecordingDraft(draft, finished.logId) ? draft : null;
    const separateDraft = !!draft && !matchingDraft;
    const existing = repo.getSnapshot().logs[finished.logId];
    const activeLog = logId === finished.logId ? log : null;
    const base = activeLog || matchingDraft?.log || existing || { timeZone: finished.sourceTripId ? state?.trips[finished.sourceTripId]?.timeZone : undefined, notes: '', paddleAgain: '' as const, water: [] };
    const value = { ...base, sourceTripId: finished.sourceTripId, route: finished.route, ...recordingStart(finished.startedAt, base.timeZone), track: finished.track };
    if (!separateDraft) { setLog(value); setLogId(finished.logId); }
    const id = await repo.saveLog(value, finished.logId, activeLog ? logRevision.current : matchingDraft?.logRevision ?? existing?.revision ?? 0);
    logRevision.current = repo.getSnapshot().logs[id]?.revision ?? logRevision.current;
    await clearPaddleTrackingSession(); setTracking(null);
    setLog(null); setEditing(null); setViewLogId(id);
    if (!separateDraft) await clearEditorDraft();
    await sync(); setMessage(repo.getSnapshot().pending.some(p => p.id === finished.logId)
      ? 'Track saved on this device. It has not synced yet; review the saved change below.'
      : 'Track saved privately. Add notes or photos to finish your recap.');
  }
  function openTrackingRecap(session = tracking) {
    if (!session) return;
    if (!repo || session.ownerUid !== repo.uid) { setMessage('Sign in to the account that started this private GPS track.'); return; }
    if (!canOpenEditor()) return;
    if (draft && !isRecordingDraft(draft, session.logId)) {
      setMessage('Finish and save the recording first. Your other draft will stay on this device.');
      return;
    }
    const existing = state?.logs[session.logId];
    const unfinished = (logId === session.logId ? log : null) ?? draft?.log;
    logRevision.current = unfinished ? (draft?.logId === session.logId ? draft.logRevision : logRevision.current) : existing?.revision ?? 0;
    setLogId(session.logId);
    const value = unfinished || existing;
    setEditing(null); setPanel(null); setDraft(null); setRoutePickerCustom(false); setRoutePickerKey(n => n + 1);
    setLogMode('record');
    setLog(value ? (session.track ? { ...value, track: session.track } : value) : {
      sourceTripId: session.sourceTripId, route: session.route,
      ...recordingStart(session.startedAt, session.sourceTripId ? state?.trips[session.sourceTripId]?.timeZone : undefined),
      notes: '', paddleAgain: '', water: [],
      ...(session.track ? { track: session.track } : {}),
    });
  }
  async function link(purpose: 'view' | 'invite') {
    const token = Crypto.randomUUID().replaceAll('-', '') + Crypto.randomUUID().replaceAll('-', '');
    await repo!.command(selected, { type: 'link', purpose, token }); await repo!.sync();
    if (repo!.getSnapshot().pending.some(p => p.id === selected)) throw new Error('Connect and finish syncing before sharing a link.');
    const url = resolveWebUrl(`/trips/?id=${selected}#${purpose}=${token}`); setShareLink(url);
    await Share.share({ message: `${trip!.title}\n${url}` });
  }
  async function addPhotos(destinationId = logId) {
    if (!repo || !destinationId) return;
    const existing = repo.getSnapshot().logs[destinationId]?.photos.length ?? 0;
    const queued = repo.getSnapshot().pending.filter(p => p.kind === 'photo' && p.id === destinationId).length;
    const remaining = Math.max(0, 10 - existing - queued);
    if (!remaining) throw new Error('This paddle already has 10 saved or queued photos.');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: remaining, quality: 0.85 });
    if (result.canceled) return;
    const session = repo, destination = destinationId;
    for (const image of result.assets.slice(0, remaining)) {
      if ((image.fileSize || 0) > 10 * 1024 * 1024) throw new Error('Choose photos smaller than 10 MiB.');
      const transformed = await manipulateAsync(image.uri, [{ resize: image.width > image.height ? { width: Math.min(image.width, 1920) } : { height: Math.min(image.height, 1920) } }], { compress: 0.8, format: SaveFormat.JPEG, base64: true });
      if (!transformed.base64) throw new Error('This photo could not be read. Please select it again.');
      // Persist bytes with the queued operation; temporary picker URIs do not survive reliably.
      await session.photo(destination, transformed.base64);
    }
    await sync();
    if (destinationId === logId) logRevision.current = repo.getSnapshot().logs[destinationId]?.revision ?? logRevision.current;
  }
  const routeFields = (route: TripPlan['route'], update: (value: TripPlan['route']) => void) => <TripRoutePicker
    key={routePickerKey} route={route} onChange={update} disabled={busy || (!!log && tracking?.logId === logId)} initialCustom={routePickerCustom} recentRoutes={recentRoutes}
    onSearch={() => { setRouteQuery(''); setRouteSearchOpen(true); }}
  />;
  const planning = choosingRoute === 'plan' || !!editing;
  const recording = choosingRoute === 'record' || (!!log && logMode === 'record');
  const preparing = recording && !tracking && !choosingRoute;
  const issue = showPlanError && editing ? planIssue(editing) : undefined;
  const overview = !choosingRoute && !editing && !log && !selected && !viewLogId;
  const trips = useMemo(() => Object.values(state?.trips ?? {}), [state?.trips]);
  const upcomingTrips = useMemo(() => trips
    .filter(t => t.status === 'planned')
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')), [trips]);
  const pastTrips = useMemo(() => trips.filter(t => t.status !== 'planned' && !latestByTrip.has(t.id)), [trips, latestByTrip]);
  const recentRoutes = useMemo(() => [...new Map([...trips, ...paddleLogs].filter(item => item.route.name.trim()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(item => [JSON.stringify(item.route), item.route] as const)).values()].slice(0, 3), [trips, paddleLogs]);
  const searchTerm = search.trim();
  const searchingTrips = isFocused && overview && Boolean(searchTerm);
  const catalog = useRiverCatalogQuery(searchingTrips);
  const matchesTrip = useMemo(() => searchTerm ? createTripSearch(searchTerm, catalog.data?.rivers.map(c => c.river) ?? []) : null,
    [searchTerm, catalog.data]);
  const featuredTrip = overview && tab === 'upcoming' && !searchTerm ? nextDatedTrip(upcomingTrips, new Date(calendarNow)) : undefined;
  const filteredUpcoming = useMemo(() => !matchesTrip ? upcomingTrips : upcomingTrips.filter(t => matchesTrip(t.route, t.title)), [upcomingTrips, matchesTrip]);
  const filteredPastTrips = useMemo(() => !matchesTrip ? pastTrips : pastTrips.filter(t => matchesTrip(t.route, t.title)), [pastTrips, matchesTrip]);
  const filteredPaddleLogs = useMemo(() => !matchesTrip ? paddleLogs : paddleLogs.filter(l => matchesTrip(l.route, l.notes)), [paddleLogs, matchesTrip]);
  const pastCount = pastTrips.length + paddleLogs.length;
  const totals = useMemo(() => journalTotals(paddleLogs, pastTrips, repo?.uid ?? ''), [paddleLogs, pastTrips, repo?.uid]);
  const visiblePastCount = filteredPastTrips.length + filteredPaddleLogs.length;
  const canExpandRecording = tracking && editorStatus === 'ready' && (!draft || isRecordingDraft(draft, tracking.logId));
  const recordingCard = (compact = false) => tracking ? <RecordingControls tracking={tracking}
    isFallback={compact && !canExpandRecording} busy={busy} onOpen={compact && canExpandRecording ? () => openTrackingRecap() : undefined} onPause={() => run(pauseRecording)} onResume={() => run(resumeRecording)}
    onFinish={() => run(finishRecording)} onDiscard={() => run(discardRecording)} /> : null;
  const libraryVisible = repo && overview;
  const syncLabel = state?.lastSync && !state.pending.length && !syncFailed
    ? 'Synced ' + new Date(state.lastSync).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : undefined;
  const rows = !libraryVisible ? [] : tab === 'past' ? historyRows(filteredPaddleLogs, filteredPastTrips)
    : upcomingTripRows(filteredUpcoming, featuredTrip?.id, new Date(calendarNow), earlierExpanded || !!searchTerm);
  const tools = <LibraryTools inHeader={!stackScreen} syncLabel={syncLabel} searchOpen={searchOpen}
    onSearch={libraryVisible ? () => {
      scrollToTop(false);
      if (searchOpen) setSearch('');
      setSearchOpen(!searchOpen);
    } : undefined}
    onOffline={() => router.push({ pathname: '/saved', params: { tab: 'offline' } })}
    onLog={libraryVisible && !tracking && !busy ? () => startLog() : undefined} />;
  const launchTrip = featuredTrip && tripPhase(featuredTrip, new Date(calendarNow)) === 'today' ? featuredTrip : undefined;
  const planActions = <View style={styles.primaryActions}>
    <AppButton label="Plan a trip" icon="map-marker-plus-outline" disabled={busy} onPress={() => startPlanning()} style={styles.planAction} />
    <AppButton label="Record paddle" icon="record-rec" variant="secondary" disabled={busy} onPress={() => startLog(launchTrip, 'record')} style={styles.planAction} />
  </View>;
  function openPanel(value: TripPanel) {
    setMemberName(trip?.members.find(m => m.uid === repo?.uid)?.name || '');
    setPanel(value); setVehicleFormOpen(false); setShareLink('');
  }
  function tripActions(plan: Trip) {
    const phase = tripPhase(plan, new Date(calendarNow));
    const actions = {
      edit: { label: phase === 'undated' ? 'Set trip date' : 'Edit trip', icon: 'pencil-outline', onPress: editTrip },
      view: { label: 'View recap', icon: 'notebook-outline', onPress: () => setViewLogId(tripRecap!.id) },
      record: { label: tripRecap ? 'Record another paddle' : 'Record paddle', icon: 'record-rec', onPress: () => startLog(plan, 'record') },
      log: { label: 'Log a past paddle', icon: 'notebook-plus-outline', onPress: () => startLog(plan) },
      repeat: { label: 'Plan this route again', icon: 'replay', onPress: () => startPlanning(plan.route) },
    } satisfies Record<string, MenuAction>;
    const primary = actions[tripAction(phase, !!tripRecap)];
    const menu: MenuAction[] = [actions.edit, actions.record, ...(tripRecap ? [] : [actions.log]), actions.repeat,
      { label: 'Recent changes', icon: 'history', onPress: () => openPanel('activity') },
      { label: 'Manage trip', icon: 'tune-variant', onPress: () => openPanel('manage') }];
    if (!isActivePlan(phase)) {
      if (plan.ownerUid === repo?.uid) menu.push({ label: 'Invite & share', icon: 'share-variant-outline', onPress: () => openPanel('sharing') });
      if (!plan.shuttle.length) menu.push({ label: 'Add shuttle', icon: 'car-outline', onPress: () => openPanel('shuttle') });
    }
    return { phase, primary, menu: menu.filter(action => action !== primary) } as const;
  }
  const rides = trip && repo ? shuttlePlan(trip, repo.uid) : null;
  const waitingForRide = state?.pending.some(p => p.kind === 'trip' && p.id === selected &&
    ['seat', 'vehicle', 'remove-vehicle', 'rsvp'].includes(p.input.command.type));
  const detail = trip && !planning && !log && !viewLogId && !panel ? tripActions(trip) : null;
  const recapping = !!savedLog && !planning && !log;
  const pageTitle = recording ? (choosingRoute && log ? 'Change route' : 'Record a paddle') : detail ? 'Trip overview' : recapping ? 'Paddle recap' : null;
  const recapActions: MenuAction[] = [{ label: 'Edit paddle recap', icon: 'pencil-outline', onPress: editRecap }];
  if (savedLog?.sourceTripId && state?.trips[savedLog.sourceTripId]) {
    const id = savedLog.sourceTripId;
    recapActions.push({ label: 'Open trip plan', icon: 'calendar-outline', onPress: () => { setSelected(id); setViewLogId(''); } });
  }
  const pageMenu: MenuAction[] | undefined = recording && tracking
    ? [{ label: 'Discard recording', icon: 'trash-can-outline', onPress: () => confirmDiscard(() => run(discardRecording)) }]
    : recapping ? recapActions : detail?.menu;
  const pageBack = choosingRoute && log ? 'Back to recording setup' : recording && log ? (tracking ? 'Close recording' : 'Save draft & close')
    : recapping && trip ? 'Trip overview' : 'All trips';
  const header = <>
    {overview && stackScreen && tools}
    {!overview && !planning && !pageTitle ? <TripScreenHeader
      title={log ? (logMode === 'past' ? 'Log a past paddle' : 'Edit paddle recap') : viewLogId ? 'Paddle recap' : panel ? ({ crew: 'Paddling crew', shuttle: vehicleFormOpen ? (vehicleEdit ? 'Edit vehicle' : 'Add vehicle') : 'Shuttle', sharing: 'Invite & share', activity: 'Recent changes', manage: 'Trip options' })[panel] : 'Trip overview'}
      context={log ? log.route.name : viewLogId ? savedLog?.route.name : panel ? trip?.title : undefined}
      backLabel={log ? 'Save draft & close' : vehicleFormOpen ? 'Shuttle' : panel || (viewLogId && trip) ? 'Trip overview' : 'All trips'}
      onBack={back} disabled={busy}
    /> : null}
    {tracking && !log && !editing ? recordingCard(true) : null}
    {libraryVisible ? <>
      <View style={styles.libraryTools}>
        <TripTabs tab={tab} upcomingCount={upcomingTrips.length} pastCount={pastCount} onSelect={setTab} />
      </View>
      {searchOpen ? <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} />
        <TextInput ref={searchRef} autoFocus editable={!busy} accessibilityLabel="Search trips and routes" value={search} onChangeText={setSearch} placeholder="River or trip name" placeholderTextColor={colors.textMuted} style={styles.searchInput} />
        {search ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setSearch(''); searchRef.current?.focus(); }} style={styles.clearSearch}><MaterialCommunityIcons name="close-circle" size={20} color={colors.textMuted} /></Pressable> : null}
      </View> : null}
    </> : null}
    {editorStatus === 'unreadable' ? <View style={styles.startCard}>
      <Text accessibilityLiveRegion="polite" style={styles.body}>Couldn’t open your draft. Retry before editing so you don’t lose your changes.</Text>
      <AppButton label="Retry draft" disabled={busy} onPress={() => { setMessage(''); setEditor(null); }} />
      <AppButton label="Discard unreadable draft" variant="secondary" disabled={busy}
        onPress={() => confirm('Permanently discard this draft? Unsaved edits will be lost.', clearEditorDraft)} />
    </View> : null}
    {overview && tracking && draft && !isRecordingDraft(draft, tracking.logId) ?
      <Text style={styles.hint}>Your other draft will be available after you finish recording.</Text> : null}
    {overview && draft && !tracking ? <View style={styles.draftNotice}>
      <Pressable accessibilityRole="button" accessibilityLabel="Resume draft" disabled={busy} onPress={resumeDraft} style={({ pressed }) => [styles.draftResume, pressed && { opacity: 0.7 }]}>
        <MaterialCommunityIcons name="file-document-edit-outline" size={22} color={colors.accentDeep} /><View style={styles.draftCopy}><Text style={styles.draftTitle}>{draft.editing ? 'Resume trip draft' : draft.logMode === 'record' ? 'Resume recording setup' : 'Resume paddle log'}</Text><Text numberOfLines={2} style={styles.logPreviewMuted}>{draft.editing?.route.name || draft.log?.route.name || 'Continue where you left off.'}</Text></View><MaterialCommunityIcons name="chevron-right" size={20} color={colors.accentDeep} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Discard draft" disabled={busy} onPress={() => confirm('Discard this unfinished draft?', clearEditorDraft)} style={styles.draftDiscard}><MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.textMuted} /></Pressable>
    </View> : null}
    {message ? <View style={styles.notice} accessibilityLiveRegion="polite"><MaterialCommunityIcons name="information-outline" size={18} color={colors.accentDeep} /><Text style={styles.noticeText}>{message}</Text></View> : null}
    {overview && !tracking && !searchTerm && (!repo || tab === 'upcoming') && <>
      <SavedTripDrafts inTrips />
      <SavedOfflineTrips hideEmpty />
    </>}
    {!repo && overview ? <PlanPaddleCard guest>
      <View style={styles.welcomeActions}>
        <AppButton label="Choose a route" icon="magnify" onPress={() => startPlanning(undefined, 'search')} style={styles.welcomeAction} />
        <AppButton label="Custom route" variant="secondary" onPress={() => startPlanning(undefined, 'custom')} style={styles.welcomeAction} />
      </View>
      {canSignIn ? <Pressable accessibilityRole="button" style={styles.signIn} onPress={() => run(signIn)}>
        <Text style={styles.linkText}>Sign in to sync trips</Text>
      </Pressable> : null}
    </PlanPaddleCard> : null}
    {invitation && params.id && selected === params.id ? <InvitationCard
      invitePreview={invitePreview} inviteError={inviteError} joinError={joinError} hasAccess={!!state?.trips[selected]}
      busy={busy} canSignIn={canSignIn} signedIn={!!repo} onRetry={() => setInviteAttempt(n => n + 1)} onSignIn={() => run(signIn)}
      onJoin={() => {
        if (!repo || !invitePreview) return;
        run(async () => {
            setJoinError('');
            try { await repo.command(selected, { type: 'join', token: invitation }); }
            catch (error) {
              if (tripSession() !== repo) return;
              const failure = tripJoinFailure(error);
              if (failure.unavailable) {
                setInvitePreview(null);
                setInviteError('unavailable');
                if (params.shared) void discardSharedTrip(params.shared);
              } else setJoinError(failure.message);
              return;
            }
            if (params.shared && !await readSharedTrip(params.shared)) return;
            if (tripSession() !== repo || !navigation.isFocused()) return;
            setInvitation('');
            if (params.shared && !editing && !log && !vehicleEdit) {
              router.setParams({ id: selected, shared: undefined });
              void discardSharedTrip(params.shared);
            }
        });
      }} /> : null}
    {repo && syncFailed && !state?.pending.length ? <AppButton disabled={busy} label="Retry sync" variant="secondary" onPress={() => run(sync)} /> : null}
    {state?.pending.length ? <SectionCard title={`${state.pending.length} saved change${state.pending.length === 1 ? '' : 's'} waiting to sync`}><AppButton disabled={busy} label="Sync now" variant="secondary" onPress={() => run(sync)} />{state.pending.filter(p => p.error).map(p => <AppButton disabled={busy} key={p.key} label={`Review ${tripSyncRecovery(p).title.toLowerCase()}`} onPress={() => { setRecover(p); scrollToTop(true); }} variant="secondary" />)}</SectionCard> : null}
    {recover ? <TripSyncRecoveryCard key={recover.key} work={state?.pending.find(p => p.key === recover.key) || recover} busy={busy}
      onRetry={() => run(async () => {
        const before = new Set(repo!.getSnapshot().pending.map(p => p.key));
        await repo!.retry(recover.key);
        const remaining = repo!.getSnapshot().pending.find(p => p.key === recover.key || (p.id === recover.id && p.kind === recover.kind && !before.has(p.key)));
        setRecover(remaining || null); setMessage(remaining ? 'This change still needs attention. Your saved details are kept on this device.' : 'Change synced.');
      })}
      onDiscard={() => Alert.alert('Discard this unsynced change?', 'Your local change will be removed. The latest synced version will be kept.', [
        { text: 'Keep changes', style: 'cancel' }, { text: 'Discard change', style: 'destructive', onPress: () => run(async () => { setMessage(''); await repo!.discard(recover.key); setRecover(null); setMessage('Local change discarded.'); }) },
      ])}
      onShare={text => run(async () => { await Share.share({ message: text }); })} onClose={() => setRecover(null)} /> : null}
    {choosingRoute ? <PlanRoute recent={recentRoutes} disabled={busy} onSelect={selectEditorRoute}
      onSearch={() => { setRouteQuery(''); setRouteSearchOpen(true); }} />
    : editing ? <>
      <TripRoutePicker key={routePickerKey} planning route={editing.route} disabled={busy}
        onChange={updateEditingRoute} onSearch={() => setChoosingRoute('plan')} />
      <PlanFields editing={editing} setEditing={setEditing} busy={busy}
        planSection={planSection} setPlanSection={setPlanSection} />
    </> : preparing && log ? <>
      <TripRoutePicker key={routePickerKey} planning route={log.route} disabled={busy}
        onChange={route => setLog({ ...log, route })} onSearch={() => setChoosingRoute('record')} />
      <View style={styles.journalEntry}>
        <View style={styles.recapPrivacy}>
          <MaterialCommunityIcons name="lock-outline" size={20} color={colors.accentDeep} />
          <Text style={styles.planHeading}>Private GPS track</Text>
        </View>
        <Text style={styles.body}>Only you can see your track. GPS runs from the time you start until you pause or finish.</Text>
        <Text style={styles.hint}>Recording can continue with your screen locked.</Text>
      </View>
    </> : log && tracking ? recordingCard() : log ? <SectionCard title={logMode === 'past' ? 'Remember this paddle' : 'Your paddle notes'} subtitle="Notes and photos stay private to your account.">
      <Field disabled={busy} label="Notes" placeholder="What made this paddle memorable?" value={log.notes} multiline onChange={notes => setLog({ ...log, notes })} />
      {logMode === 'edit' ? <AppButton label={recapDetailsOpen ? 'Hide route & paddle details' : 'Edit route & paddle details'} icon="tune-variant" variant="secondary" disabled={busy} expanded={recapDetailsOpen} onPress={() => setRecapDetailsOpen(value => !value)} /> : null}
      {logMode !== 'edit' || recapDetailsOpen ? <>
      {routeFields(log.route, route => setLog({ ...log, route }))}
      <ScheduleField label="Date paddled" value={log.date} dateOnly disabled={busy} onChange={date => setLog({ ...log, date })} />
      <AppButton label="Launch time & time zone" variant="secondary" disabled={busy} expanded={logTimeDetailsOpen} onPress={() => setLogTimeDetailsOpen(value => !value)} />
      {logTimeDetailsOpen ? <>
      <Field disabled={busy} label="Launch time (optional, HH:MM)" value={log.time} onChange={time => setLog({ ...log, time })} />
      <Field disabled={busy} label="Time zone" value={log.timeZone} onChange={timeZone => setLog({ ...log, timeZone })} />
      </> : null}
      <Text style={styles.heading}>Would paddle again?</Text><View style={styles.primaryActions}>{(['yes', 'no', 'unsure'] as const).map(v => <AppButton key={v} selected={log.paddleAgain === v} label={v === 'yes' ? 'Yes' : v === 'no' ? 'No' : 'Unsure'} variant={log.paddleAgain === v ? 'primary' : 'secondary'} disabled={busy} style={styles.primaryAction} onPress={() => setLog({ ...log, paddleAgain: v })} />)}</View>
      <Text style={styles.heading}>Water observation</Text><Text style={styles.hint}>Record the level during your paddle, with its source and measurement time.</Text>
      <AppButton disabled={busy} label={waterDetailsOpen ? 'Hide water observations' : 'Add a water observation (optional)'} variant="secondary" onPress={() => setWaterDetailsOpen(value => !value)} />
      {waterDetailsOpen ? <>
      {log.route.slug ? <AppButton disabled={busy} label="Find a recorded water reading" variant="secondary" onPress={() => run(async () => {
        const result = await apiClient.getRiverHistory(log.route.slug, { days: 30 });
        const suggestion = historicalWaterSuggestion(result.result, log.date, log.timeZone);
        if (!suggestion) throw new Error('No recorded reading is available for this date. Add your own observation if you have one.');
        setLog({ ...log, water: [suggestion] }); setMessage(suggestion.note);
      })} /> : null}
      {(['value', 'unit', 'gaugeName', 'measuredAt', 'source', 'note'] as const).map(key => <Field disabled={busy} key={key} label={({ value: 'Level / flow', unit: 'Unit (ft, cfs, m³/s)', gaugeName: 'Gauge / location', measuredAt: 'Measurement date and time', source: 'Source', note: 'Observation notes' })[key]} value={log.water[0]?.[key] || ''} onChange={text => setLog({ ...log, water: [{ ...(log.water[0] || emptyWater()), [key]: text }] })} />)}
      </> : null}
      </> : null}
      <AppButton disabled={busy} label="Save paddle" onPress={() => run(async () => { if (tracking) throw new Error('Finish the recording before saving this recap.'); const id = await repo!.saveLog(log, logId || undefined, logRevision.current); setLogId(id); logRevision.current = repo!.getSnapshot().logs[id]!.revision; setLog(null); setViewLogId(id); await clearEditorDraft(); await sync(); setMessage(repo!.getSnapshot().pending.length ? '' : 'Paddle recap saved.'); })} />
      {state?.logs[logId] ? <><Text style={styles.heading}>Photos</Text><AppButton disabled={busy} label="Add photos to recap" variant="secondary" onPress={() => run(addPhotos)} />{state.logs[logId]!.photos.map(p => <View key={p.id}><PrivatePhoto repo={repo!} logId={logId} id={p.id} /><AppButton disabled={busy} label="Remove photo" variant="secondary" onPress={() => confirm('Remove this photo?', async () => { await repo!.client.removePhoto(logId, p.id); await sync(); logRevision.current = repo!.getSnapshot().logs[logId]?.revision ?? logRevision.current; })} /></View>)}{!tracking ? <AppButton disabled={busy} label="Delete paddle" variant="secondary" onPress={() => confirm('Delete this log and its photos?', async () => { await repo!.deleteLog(logId); setLog(null); setViewLogId(''); await clearEditorDraft(); await sync(); })} /> : null}</> : <Text style={styles.hint}>Save the recap to add photos.</Text>}
      <AppButton disabled={busy} label="Save draft & close" variant="secondary" onPress={() => run(closeEditor)} />
    </SectionCard> : savedLog && repo ? <>
      <PaddleRecap repo={repo} savedLog={savedLog} busy={busy} editRecap={editRecap}
        onAddPhotos={() => run(() => addPhotos(savedLog.id))} />
      <AppButton disabled={busy} label="Plan this route again" icon="replay" variant="secondary" onPress={() => startPlanning(savedLog.route)} />
    </> : trip && repo && panel ? <>
      {panel === 'crew' ? <>
        <SectionCard title="Your place in the crew">
          <Text style={styles.label}>YOUR RSVP</Text>
          <View style={styles.primaryActions}>{(['going', 'maybe', 'not-going'] as const).map(rsvp => <AppButton key={rsvp} selected={trip.members.find(m => m.uid === repo.uid)?.rsvp === rsvp} label={rsvpLabel(rsvp)} variant={trip.members.find(m => m.uid === repo.uid)?.rsvp === rsvp ? 'primary' : 'secondary'} disabled={busy} onPress={() => run(() => command({ type: 'rsvp', rsvp }))} style={styles.primaryAction} />)}</View>
          <Field disabled={busy} label="My name for this trip" value={memberName} onChange={setMemberName} />
          <AppButton disabled={busy} label="Save my name" variant="secondary" onPress={() => run(async () => { await command({ type: 'name', name: memberName.trim() }); setPanel(null); })} />
        </SectionCard>
        <SectionCard title="Paddling partners">{trip.members.map(m => <View key={m.uid} style={styles.section}>
          <Text style={styles.body}>{m.name}{m.uid === repo.uid ? ' (you)' : ''}</Text><Text style={styles.hint}>{rsvpLabel(m.rsvp)}{m.role === 'owner' ? ' · Organizer' : ''}</Text>
          {trip.ownerUid === repo.uid && m.uid !== repo.uid ? <View style={styles.primaryActions}>
            <AppButton label="Remove" accessibilityLabel={`Remove ${m.name}`} variant="secondary" disabled={busy} style={styles.primaryAction} onPress={() => confirm('Remove this paddler?', () => command({ type: 'remove-member', uid: m.uid }))} />
            <AppButton label="Make organizer" accessibilityLabel={`Make ${m.name} organizer`} variant="secondary" disabled={busy} style={styles.primaryAction} onPress={() => confirm('Transfer organizer permissions?', () => command({ type: 'transfer', uid: m.uid }))} />
          </View> : null}
        </View>)}</SectionCard>
      </> : panel === 'shuttle' ? vehicleFormOpen ? <SectionCard title={vehicleEdit ? 'Vehicle details' : 'Your vehicle'} subtitle="Visible only to trip members.">
        {(['label', 'meeting', 'time', 'parkedAt', 'note'] as const).map(k => <Field disabled={busy} key={k} label={({ label: 'Vehicle / driver', meeting: 'Meeting place (optional)', time: 'Meeting time (HH:MM, optional)', parkedAt: 'Car stays at (optional)', note: 'Shuttle notes (optional)' })[k]} value={vehicle[k]} multiline={k === 'note'} onChange={v => setVehicle({ ...vehicle, [k]: v })} />)}
        <Field label="Passenger seats, excluding driver" keyboardType="number-pad" disabled={busy} value={capacity} onChange={setCapacity} />
        <Text style={styles.hint}>Offer 0 to 20 seats. Leave room for gear.</Text>
        <AppButton disabled={busy} label="Save vehicle" onPress={() => run(async () => {
          setMessage('');
          if (!vehicle.label.trim()) throw new Error('Name the vehicle or driver so your crew can recognize it.');
          const taken = vehicleEdit?.vehicle.passengers.length ?? 0;
          const seats = passengerCapacity(capacity, taken);
          if (seats === null) throw new Error(`Enter a whole number from ${taken} to 20. Keep seats for assigned riders.`);
          await repo.command(selected, { type: 'vehicle', vehicle: { ...vehicle, label: vehicle.label.trim(), id: vehicleEdit?.vehicle.id || Crypto.randomUUID(), driverUid: vehicleEdit?.vehicle.driverUid || repo.uid, seats, passengers: vehicleEdit?.vehicle.passengers || [] } }, vehicleEdit?.revision);
          setVehicleFormOpen(false); setVehicleEdit(null); await sync();
        })} />
        <AppButton disabled={busy} label="Cancel" variant="secondary" onPress={() => { setVehicleFormOpen(false); setVehicleEdit(null); }} />
      </SectionCard> : <SectionCard title="Shuttle plan" subtitle="Keep vehicles, drivers, and meeting details in one place.">
        {waitingForRide ? <Text accessibilityLiveRegion="polite" style={styles.hint}>Waiting for sync. Confirm assignments after the update.</Text> :
          rides?.summary && trip.shuttle.length > 0 ? <Text style={styles.body}>{rides.summary}</Text> : null}
        {trip.members.find(m => m.uid === repo.uid)?.rsvp !== 'going' &&
          <AppButton label="Review my RSVP" variant="secondary" disabled={busy} onPress={() => openPanel('crew')} />}
        {trip.shuttle.map(v => {
          const action = rides?.action(v);
          return <View key={v.id} style={styles.section}>
          <Text style={styles.heading}>{v.label}</Text>
          {v.meeting ? <TripFact label="MEET AT" value={[v.meeting, v.time].filter(Boolean).join(' · ')} /> : v.time ? <TripFact label="MEETING TIME" value={v.time} /> : null}
          {v.parkedAt ? <TripFact label="CAR STAYS AT" value={v.parkedAt} /> : null}{v.note ? <Text style={styles.body}>{v.note}</Text> : null}
          <Text style={styles.body}>Driver · {rides?.name(v.driverUid)} · {rides?.seats(v)}</Text>
          {!!v.passengers.length && <Text style={styles.body}>Riders · {v.passengers.map(id => rides?.name(id)).join(', ')}</Text>}
          {action && trip.status === 'planned' && <AppButton label={action} accessibilityLabel={action + ', ' + v.label}
            disabled={busy || waitingForRide} variant="secondary" onPress={() => {
              const leaving = rides?.ride?.id === v.id;
              const change = () => command({ type: 'seat', vehicleId: leaving ? null : v.id });
              if (rides?.ride) confirm(leaving ? 'Leave your seat in ' + v.label + '?' : 'Move from ' + rides.ride.label + ' to ' + v.label + '?', change);
              else run(change);
            }} />}
          {v.driverUid === repo.uid || trip.ownerUid === repo.uid ? <View style={styles.primaryActions}>
            <AppButton label="Edit vehicle" variant="secondary" disabled={busy || waitingForRide} style={styles.primaryAction} onPress={() => { setCapacity(String(v.seats)); setVehicleEdit({ vehicle: v, revision: trip.revision }); setVehicle({ label: v.label, meeting: v.meeting, time: v.time, parkedAt: v.parkedAt, note: v.note }); setVehicleFormOpen(true); }} />
            <AppButton label="Remove" accessibilityLabel={`Remove ${v.label}`} variant="secondary" disabled={busy} style={styles.primaryAction} onPress={() => confirm('Remove this vehicle?', () => command({ type: 'remove-vehicle', vehicleId: v.id }))} />
          </View> : null}
        </View>;
        })}
        {!trip.shuttle.length ? <Text style={styles.body}>No vehicles yet. Add one when your group needs a shuttle.</Text> : null}
        {rides?.ride && <Text style={styles.hint}>Leave your passenger seat before adding a vehicle.</Text>}
        {!rides?.driver && !rides?.ride && <AppButton disabled={busy || waitingForRide} label="Add my vehicle" onPress={() => { setCapacity('0'); setVehicle({ label: '', meeting: '', time: '', parkedAt: '', note: '' }); setVehicleEdit(null); setVehicleFormOpen(true); }} />}
      </SectionCard> : panel === 'sharing' ? <SharingCard organizer={trip.ownerUid === repo.uid} busy={busy}
        shareLink={shareLink} onShare={purpose => run(() => link(purpose))}
        onRevoke={purpose => confirm(purpose === 'invite' ? 'Revoke invitation links?' : 'Revoke view links?',
          () => command({ type: 'revoke', purpose }))} />
        : panel === 'activity' ? <SectionCard title="Updates from your crew">
        <Text style={styles.hint}>{syncFailed ? 'Could not refresh changes.' : syncLabel && state?.lastSync
          ? 'Last synced ' + new Date(state.lastSync).toLocaleString() : 'Changes may still be syncing.'}</Text>
        <AppButton label="Refresh changes" variant="secondary" disabled={busy} onPress={() => run(sync)} />
        {trip.activity.slice(-10).reverse().map(a => <View key={a.revision} style={styles.section}><Text style={styles.body}>{trip.members.find(m => m.uid === a.actor)?.name || 'Paddler'} · {a.action}</Text><Text style={styles.hint}>{new Date(a.at).toLocaleString()}</Text></View>)}
        {!trip.activity.length ? <Text style={styles.hint}>No changes yet.</Text> : null}
      </SectionCard> : <SectionCard title="Manage this plan" subtitle="Changes affect everyone in the trip.">
        <AppButton disabled={busy} label="My RSVP & name" variant="secondary" onPress={() => { setMemberName(trip.members.find(m => m.uid === repo.uid)?.name || ''); setPanel('crew'); }} />
        {trip.ownerUid === repo.uid ? <>
          {trip.status !== 'completed' ? <AppButton disabled={busy} label="Mark plan completed" variant="secondary" onPress={() => run(async () => { await command({ type: 'status', status: 'completed' }); setPanel(null); })} /> : null}
          {trip.status !== 'planned' ? <AppButton disabled={busy} label="Reopen plan" variant="secondary" onPress={() => run(async () => { await command({ type: 'status', status: 'planned' }); setPanel(null); })} /> : null}
          {trip.status !== 'cancelled' ? <AppButton disabled={busy} label="Cancel trip" variant="secondary" onPress={() => confirm('Cancel this shared trip?', async () => { await command({ type: 'status', status: 'cancelled' }); setPanel(null); })} /> : null}
          <AppButton disabled={busy} label="Delete trip" variant="secondary" onPress={() => confirm('Delete this trip for everyone?', async () => { await command({ type: 'delete' }); setPanel(null); setSelected(''); router.setParams({ id: undefined }); })} />
        </> : <AppButton disabled={busy} label="Leave trip" variant="secondary" onPress={() => confirm('Leave this trip?', async () => { await command({ type: 'remove-member', uid: repo.uid }); setPanel(null); setSelected(''); router.setParams({ id: undefined }); })} />}
      </SectionCard>}
    </> : trip && repo ? <>
      {detail && <TripOverview trip={trip} uid={repo.uid} primary={detail.primary} phase={detail.phase} disabled={busy}
        onPanel={openPanel}
        onRoute={() => router.push({ pathname: '/river/[slug]', params: { slug: trip.route.slug, putin: trip.route.putInId, takeout: trip.route.takeOutId } })} />}
      {state?.recovery[trip.id] ? <SectionCard title="Recovered plan"><Text style={styles.hint}>Confirm the time zone before sharing.</Text><Text selectable style={styles.hint}>{state.recovery[trip.id]}</Text></SectionCard> : null}
    </> : libraryVisible ? <>
      {tab === 'upcoming' ? <>
        {featuredTrip && <NextPaddleCard trip={featuredTrip} disabled={busy}
          now={new Date(calendarNow)} update={tripUpdateLabel(featuredTrip, state?.viewed[featuredTrip.id])}
          onOpen={() => { setSelected(featuredTrip.id); void repo.markViewed(featuredTrip.id); }} />}
        {searchTerm && !filteredUpcoming.length ? <TripsEmptyState icon="text-search" title="No plans found"
          body="Try another river or trip name." actionLabel="Clear search" onAction={() => setSearch('')} /> : null}
        {!tracking && !searchTerm && (featuredTrip ? planActions : <PlanPaddleCard>{planActions}</PlanPaddleCard>)}
      </> : visiblePastCount ? <View style={styles.historyTitle}>
        {!searchTerm && totals.paddles ? <JournalSummary totals={totals} /> :
          <Text accessibilityRole="header" style={styles.groupHeading}>{searchTerm ? 'Results' : 'Paddle history'}</Text>}
        {!tracking && <Pressable accessibilityRole="button" accessibilityLabel="Log a past paddle" disabled={busy} onPress={() => startLog()} style={styles.pastEntry}>
          <MaterialCommunityIcons name="notebook-plus-outline" size={18} color={colors.accentDeep} />
          <Text style={styles.pastLabel}>Log a paddle</Text>
        </Pressable>}
      </View> : <TripsEmptyState
        icon={searchTerm ? 'text-search' : 'notebook-plus-outline'}
        title={searchTerm ? 'No paddles found' : 'Your paddle log starts here'}
        body={searchTerm ? 'Try another river or trip name.' : 'Add a past outing to save notes, photos, and water observations.'}
        actionLabel={searchTerm ? 'Clear search' : tracking ? undefined : 'Log a paddle'}
        onAction={searchTerm ? () => setSearch('') : tracking ? undefined : () => startLog()}
      />}
    </> : null}
  </>;
  const showBoard = overview && !stackScreen;
  const pageStyle = { marginTop: stackScreen || showBoard || planning || pageTitle ? 0 : topInset, backgroundColor: colors.canvas };
  const contentStyle = [styles.page, { paddingTop: spacing.md, paddingBottom: planning ? 16 : 32 + bottomContentInset }];
  return <>
  <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined} keyboardVerticalOffset={headerHeight}>
  {!stackScreen && (pageTitle || planning || showBoard) ? <BoardTopInset /> : null}
  {pageTitle && <View style={{ backgroundColor: boardGreen }}>
    <View style={styles.detailBar}>
      <Pressable accessibilityRole="button" accessibilityLabel={pageBack} disabled={busy} onPress={back} style={styles.detailBack}>
        <MaterialCommunityIcons name="arrow-left" size={24} color="#FFFFFF" />
      </Pressable>
      <Text accessibilityRole="header" style={styles.detailTitle}>{pageTitle}</Text>
      {pageMenu && <TripMenu key={pageTitle} title={recording ? 'Recording options' : recapping ? 'Recap options' : 'Trip options'} actions={pageMenu} disabled={busy} />}
    </View>
  </View>}
  {planning && <View style={{ backgroundColor: boardGreen }}>
    <View style={styles.plannerBar}>
      <Text accessibilityRole="header" style={styles.plannerTitle}>{choosingRoute && editing ? 'Change route' : editId && editing ? 'Edit trip' : 'Plan a trip'}</Text>
      <Pressable accessibilityRole="button" disabled={busy} style={styles.plannerExit} onPress={back}
        accessibilityLabel={choosingRoute ? (editing ? 'Back to details' : 'Close planner') : 'Save draft & close'}>
        {choosingRoute ? <MaterialCommunityIcons name="close" size={24} color="#FFFFFF" /> :
          <Text style={styles.plannerExitText}>Save draft & close</Text>}
      </Pressable>
    </View>
  </View>}
  {showBoard ? <View style={{ backgroundColor: boardGreen }}>
    <BoardHeader title="My trips" actions={tools} />
  </View> : null}
  {libraryVisible ? <FlatList<TripLibraryRow>
    ref={listRef} style={pageStyle} contentContainerStyle={[contentStyle, { gap: 8 }]} keyboardShouldPersistTaps="handled"
    data={rows} keyExtractor={tripLibraryKey} initialNumToRender={6} windowSize={5}
    ListHeaderComponent={<View style={styles.libraryHeader}>{header}</View>}
    ListFooterComponent={syncLabel ? <View style={styles.sync}>
      <MaterialCommunityIcons name="cloud-check-outline" size={16} color={colors.textMuted} />
      <Text style={styles.meta}>{syncLabel}</Text>
    </View> : null}
    renderItem={({ item }) => {
      if (item.kind === 'heading') {
        if (!item.toggleCount || searchTerm) return <Text accessibilityRole="header" style={styles.groupHeading}>{item.title}</Text>;
        return <Pressable accessibilityRole="button" accessibilityLabel={`${item.title} (${item.toggleCount})`}
          accessibilityState={{ expanded: earlierExpanded }} aria-expanded={earlierExpanded}
          style={styles.earlierToggle} onPress={() => setEarlierExpanded(value => !value)}>
          <Text style={styles.earlierTitle}>{item.title} ({item.toggleCount})</Text>
          <MaterialCommunityIcons name={earlierExpanded ? 'chevron-up' : 'chevron-down'} size={22} color={colors.accentDeep} />
        </Pressable>;
      }
      if (item.kind === 'log') return <PaddleLogCard log={item.log} repo={repo}
        onOpen={() => setViewLogId(item.log.id)} />;
      const rowTrip = item.trip;
      if (item.kind === 'past') return <TripRow trip={rowTrip} onOpen={() => setSelected(rowTrip.id)} onLog={() => startLog(rowTrip)} />;
      return <TripRow trip={rowTrip} update={tripUpdateLabel(rowTrip, state?.viewed[rowTrip.id])}
        onOpen={() => { setSelected(rowTrip.id); void repo.markViewed(rowTrip.id); }} />;
    }}
  /> : <ScrollView ref={scrollRef} style={pageStyle} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
    {header}
  </ScrollView>}
  {preparing && log && <View style={[styles.planFooter, stackScreen && { paddingBottom: Math.max(insets.bottom, 10) }]}>
    <AppButton label="Start GPS recording" style={{ minHeight: 54 }} icon="record-circle-outline" busy={busy} busyLabel="Starting recording…"
      disabled={!log.route.name.trim()} onPress={() => run(startRecording)} />
  </View>}
  {editing && !choosingRoute && <View style={[styles.planFooter, stackScreen && { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {issue && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.planError}>{issue.message}</Text>}
      {repo || canSignIn ? <AppButton icon="check" disabled={busy} label={repo ? (editId ? 'Save changes' : 'Save trip plan') : 'Save and sign in'} onPress={() => run(async () => {
        const problem = planIssue(editing);
        if (problem) {
          setShowPlanError(true);
          setPlanSection(problem.section ?? null);
          if (problem.section === 'crew' || problem.section === 'itinerary') {
            requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
          } else scrollToTop(true);
          return;
        }
        const saved = await saveEditorPlan({ repo, plan: editing, editId, baseline: editingBaseline.current, signInTarget });
        if (!ownsEditor()) return;
        if ('canReturn' in saved) {
          setEditing(null);
          try { await clearEditorDraft(); }
          catch {
            if (!ownsEditor()) return;
            setMessage('Trip saved on this device. An older editor copy may remain. Sign in to sync your saved trip.');
            return;
          }
          if (!ownsEditor()) return;
          if (saved.canReturn) router.push('/account');
          else setMessage('Trip saved on this device. Sign in to sync trips, then open Trips to find your plan.');
          return;
        }
        setSelected(saved.id); setEditing(null); setViewLogId(''); setPanel(null);
        await clearEditorDraft();
        if (!ownsEditor()) return;
        await sync();
        if (!ownsEditor()) return;
        setMessage(repo?.getSnapshot().pending.length ? '' : 'Trip saved.');
      })} /> : <AppButton label="Save draft & close" disabled={busy} onPress={back} />}
  </View>}
  </KeyboardAvoidingView>
  <RouteSearchModal
    visible={routeSearchOpen}
    query={routeQuery}
    results={routeSearch.results}
    loadingDetails={routeSearch.loadingDetails}
    states={routeSearch.states}
    topInset={Math.max(insets.top, 0)}
    bottomInset={bottomContentInset}
    loading={routeSearch.loading}
    error={routeSearch.error ? 'Route search could not refresh. Try again to check the full catalog.' : undefined}
    onRetry={() => void routeSearch.retry()}
    onChange={setRouteQuery}
    onClose={() => { setRouteSearchOpen(false); setRouteQuery(''); }}
    onOpenRiver={({ details }) => { if (details) chooseRoute(details); }}
    onCreateCustom={() => {
      const route = { slug: '', name: routeQuery.trim(), putInId: '', putInName: '', takeOutId: '', takeOutName: '' };
      setRouteSearchOpen(false); setRouteQuery('');
      selectEditorRoute(route);
    }}
    onExplore={() => { setRouteSearchOpen(false); router.push('/explore'); }}
    onRequestRoute={() => { const name = routeQuery.trim(); setRouteSearchOpen(false); router.push({ pathname: '/request-route', params: { name } }); }}
    onExploreState={setRouteQuery}
  />
  </>;
}
