import { AppButton } from './app-button';
import { confirmationCount, crewProgress, groupDetails, meetingLine, partyCount } from '../lib/group-plan';
import { trackAppEvent } from '../lib/observability';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { BoardText as Text } from './board-text';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { RiverDetailApiResult, RiverRouteAccessPoint, RiverAccessPoint } from '@paddletoday/api-contract';
import { landingCoordinates, takeOutWarning } from '../river-detail/linked-landings';
import { tripSnapshotMessage } from '../lib/trip-snapshot';
import { routeSelectionFacts } from '@paddletoday/api-contract';
import { buildFloatPlanMessage, type TripPlanInput } from '@paddletoday/trip-pack';
import { resolveApiUrl, resolveWebUrl } from '../lib/api-base-url';
import { routeOutlineNotice } from '../lib/route-outline';
import { openExternalUrl } from '../lib/external-links';
import { useTripDraft } from '../hooks/use-trip-draft';
import { suggestedLaunch, changeLaunchDate, tripTimingError, localTripTime as localInput, parseTripTime as parseLocal } from '../lib/trip-time';
import { TripTimeField, type TripTimeFieldHandle } from './trip-time-field';
import { TripDraftNotice } from './trip-draft-notice';
import { router } from 'expo-router';
import { saveGuestTripForSignIn } from '../lib/guest-trip-plans';
import { tripGpxPath } from '@paddletoday/api-contract/gpx-downloads';
import { newTripPlan } from '@paddletoday/api-contract';
import { compactPaddleTime } from '../lib/route-facts';
import { tripSession } from '../lib/trip-session';
import { PrepareOfflineTrip } from './offline-trip-actions';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

type PrepareTripSheetProps = {
  visible: boolean;
  offlineFirst?: boolean;
  detail: RiverDetailApiResult;
  putIn?: RiverAccessPoint;
  takeOut?: RiverAccessPoint;
  accessPoints: RiverRouteAccessPoint[];
  onClose: (navigating?: boolean) => void;
  onAction?: (action: 'gpx' | 'calendar' | 'float_plan' | 'trip_share_link') => void;
};

export function PrepareTripSheet({ visible, offlineFirst = false, detail, putIn, takeOut, accessPoints, onClose, onAction }: PrepareTripSheetProps) {
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const { distanceMiles, minutes: estimated, timeLabel } = routeSelectionFacts(
    detail.river, accessPoints, putIn?.id, takeOut?.id,
  );
  const defaults = useMemo(() => ({ ...defaultTimes(estimated?.max, detail.winter?.code === 'past'), groupSize: '', boat: '', vehicle: '', note: '' }), [estimated?.max, visible, detail.winter?.code]);
  const { session: draftSession, state: draftState } = useTripDraft({ routeSlug: detail.river.slug, putInId: putIn?.id ?? null, takeOutId: takeOut?.id ?? null,
    landingCoordinates: putIn && takeOut ? landingCoordinates(putIn, takeOut) : undefined,
    routeName: detail.river.name, putInName: putIn?.name, takeOutName: takeOut?.name }, defaults, visible);
  const { launch, expected, checkIn, groupSize, boat, vehicle, note } = draftState.draft;
  const exitWarning = takeOutWarning(takeOut?.name, detail.river.safetyProfile?.hazards.includes('access_uncertain'));
  const [gearOpen, setGearOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const localOnly = !tripSession() && Platform.OS !== 'web' && process.env.EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED !== '1';
  const [crewOpen, setCrewOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const crew = draftState.draft;
  const confirmed = confirmationCount(crew);
  const size = partyCount(crew);
  const sharedNote = groupDetails(crew);
  const editedReturn = useRef(false);
  const pickLaunch = (value: string) => draftSession.update(editedReturn.current || draftSession.restored
    ? { launch: value } : changeLaunchDate(draftState.draft, value));
  const setLaunch = (launch: string) => draftSession.update({ launch });
  const setExpected = (expected: string) => { editedReturn.current = true; draftSession.update({ expected }); };
  const setCheckIn = (checkIn: string) => { editedReturn.current = true; draftSession.update({ checkIn }); };
  const setGroupSize = (groupSize: string) => draftSession.update({ groupSize });
  const setBoat = (boat: string) => draftSession.update({ boat });
  const setVehicle = (vehicle: string) => draftSession.update({ vehicle });
  const setNote = (note: string) => draftSession.update({ note });
  const draftReady = draftState.phase === 'ready';
  const [closing, setClosing] = useState(false);
  const closingRequest = useRef(false);
  const [status, setStatus] = useState('');
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [calendarPending, setCalendarPending] = useState(false);
  const calendarRequest = useRef<AbortController | null>(null);
  const [verifiedGpxUrl, setVerifiedGpxUrl] = useState<string | null>(null);
  const gpxUrl = !routeOutlineNotice(detail.river.slug) && putIn?.id && takeOut?.id && hasCoordinates(putIn) && hasCoordinates(takeOut)
    ? resolveApiUrl(tripGpxPath(detail.river.slug, putIn.id, takeOut.id))
    : null;
  const [gpxPending, setGpxPending] = useState(false);
  const [sharing, setSharePending] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const downloadOnly = offlineFirst && !editingDetails;
  const [offlineBusy, setOfflineBusy] = useState(false);
  const saveInProgress = useRef(false);
  const [savingPlan, setSavingPlan] = useState(false);
  const [saveError, setSaveError] = useState('');
  const sharePending = sharing || savingPlan;
  const [shareFallback, setShareFallback] = useState<string | null>(null);
  const [shareFallbackType, setShareFallbackType] = useState<'float-plan' | 'trip-link'>('float-plan');
  const shareRequest = useRef<object | null>(null);
  const gpxRequest = useRef<AbortController | null>(null);
  const launchRef = useRef<TripTimeFieldHandle>(null);
  const expectedRef = useRef<TripTimeFieldHandle>(null);
  const checkInRef = useRef<TripTimeFieldHandle>(null);
  const groupSizeRef = useRef<TextInput>(null);
  const cancelOffline = useRef<(() => void) | null>(null);
  const registerOfflineCancellation = useCallback((cancel: (() => void) | null) => { cancelOffline.current = cancel; }, []);

  function cancelPendingRequests() {
    cancelOffline.current?.();
    shareRequest.current = null;
    const calendar = calendarRequest.current;
    calendarRequest.current = null;
    calendar?.abort();
    const gpx = gpxRequest.current;
    gpxRequest.current = null;
    gpx?.abort();
  }

  async function closeSheet() {
    if (closingRequest.current || savingPlan) return;
    // Stop external actions as soon as Close is requested, even if saving the
    // local draft is slow or fails and the sheet must remain open for recovery.
    cancelPendingRequests();
    setCalendarPending(false);
    setGpxPending(false);
    setSharePending(false);
    if (!draftReady) { onClose(); return; }
    closingRequest.current = true;
    setClosing(true);
    try { if (await draftSession.save()) onClose(); }
    finally { closingRequest.current = false; setClosing(false); }
  }

  useEffect(() => {
    editedReturn.current = false;
    setGearOpen(false);
    setToolsOpen(false);
    setCrewOpen(false);
    setEditingDetails(false);
    setStatus('');
    setSaveError('');
    setValidationAttempted(false);
    setVerifiedGpxUrl(null);
    setShareFallback(null);
    setGpxPending(false);
    setSharePending(false);
    setCalendarPending(false);
    return cancelPendingRequests;
  }, [visible, detail.river.slug, putIn?.id, takeOut?.id]);

  useEffect(() => {
    setShareFallback(null);
    setPreviewOpen(false);
  }, [launch, expected, checkIn, groupSize, boat, vehicle, sharedNote, detail.river.slug, putIn?.id, takeOut?.id]);

  const plan = buildPlan(detail, putIn, takeOut, distanceMiles, timeLabel, launch, expected, checkIn, groupSize, boat, vehicle, sharedNote);
  const validation = validate(plan, tripTimingError(draftState.draft, true));
  const validationError = validationAttempted && !validation.ok ? validation : null;
  const errorFor = (field: string) => validationError && 'field' in validationError && validationError.field === field ? validationError.message : undefined;

  function validateForExport() {
    if (!draftReady) return false;
    setValidationAttempted(true);
    setStatus('');
    if (validation.ok) return true;
    if ('field' in validation && validation.field) {
      const refs = { launch: launchRef, expected: expectedRef, checkIn: checkInRef, groupSize: groupSizeRef };
      refs[validation.field].current?.focus();
    }
    return false;
  }

  async function exportCalendar() {
    if (calendarRequest.current || !validateForExport()) return;
    const request = new AbortController();
    calendarRequest.current = request;
    setCalendarPending(true);
    setStatus('');
    const timeout = setTimeout(() => request.abort(), 15_000);
    const query = new URLSearchParams({ putin: plan.putIn.id ?? '', takeout: plan.takeOut.id ?? '', start: plan.launchAt!.toISOString(), end: plan.expectedTakeOutAt!.toISOString() });
    const url = resolveApiUrl(`/api/rivers/${detail.river.slug}/trip.ics?${query.toString()}`);
    try {
      onAction?.('calendar');
      const response = await fetch(url, { method: 'HEAD', signal: request.signal });
      if (calendarRequest.current !== request || request.signal.aborted) return;
      clearTimeout(timeout);
      if (!response.ok) {
        setVerifiedGpxUrl(null);
        const message = response.status === 400 ? 'The calendar could not be prepared. Review your access points and trip times, then try again.'
          : response.status === 404 ? 'This route could not be found for export. Refresh the route and try again.'
          : response.status === 429 ? 'Too many export requests. Wait a moment, then try again.'
          : response.status >= 500 ? 'Calendar export is temporarily unavailable. Please try again shortly.'
          : 'The calendar file could not be checked. Please try again.';
        return setStatus(message);
      }
      const opened = await openExternalUrl(url, 'Calendar export');
      if (!opened && calendarRequest.current === request) setStatus('The calendar file could not be opened. Please try again.');
    } catch {
      if (calendarRequest.current === request) setStatus(request.signal.aborted
        ? 'The calendar check timed out. Please try again.'
        : 'The calendar file could not be checked. Check your connection and try again.');
    } finally {
      clearTimeout(timeout);
      if (calendarRequest.current === request) {
        calendarRequest.current = null;
        setCalendarPending(false);
      }
    }
  }

  async function exportGpx() {
    if (!draftReady || gpxRequest.current) return;
    if (!gpxUrl) return;
    const request = new AbortController();
    gpxRequest.current = request;
    setGpxPending(true);
    setStatus('');
    const timeout = setTimeout(() => request.abort(), 15_000);
    const url = gpxUrl;
    try {
      const response = await fetch(url, { method: 'HEAD', signal: request.signal });
      if (gpxRequest.current !== request || request.signal.aborted) return;
      clearTimeout(timeout);
      if (!response.ok) {
        setVerifiedGpxUrl(null);
        const message = response.status === 400 ? 'These access points are no longer available. Refresh the route and choose your put-in and take-out again.'
          : response.status === 409 ? 'A GPX track is not available for these access points yet.'
          : response.status === 404 ? 'This route could not be found for export. Refresh the route and try again.'
          : response.status === 429 ? 'Too many export requests. Wait a moment, then try again.'
          : response.status >= 500 ? 'GPX export is temporarily unavailable. Please try again shortly.'
          : 'The GPX file could not be checked. Please try again.';
        return setStatus(message);
      }
      if (verifiedGpxUrl !== url) {
        setVerifiedGpxUrl(url);
        return;
      }
      onAction?.('gpx');
      const opened = await openExternalUrl(url, 'GPX export');
      if (!opened && gpxRequest.current === request) setStatus('The GPX file could not be opened. Please try again.');
    } catch {
      if (gpxRequest.current === request) {
        setVerifiedGpxUrl(null);
        setStatus(request.signal.aborted ? 'The GPX check timed out. Please try again.' : 'The GPX file could not be checked. Check your connection and try again.');
      }
    } finally {
      clearTimeout(timeout);
      if (gpxRequest.current === request) {
        gpxRequest.current = null;
        setGpxPending(false);
      }
    }
  }

  async function shareFloatPlan() {
    if (shareRequest.current || !validateForExport()) return;
    const request = {};
    shareRequest.current = request;
    setSharePending(true);
    setShareFallback(null);
    setStatus('');
    const message = buildFloatPlanMessage(plan);
    try {
      onAction?.('float_plan');
      const result = await Share.share({ title: `Float plan - ${detail.river.name}`, message });
      if (shareRequest.current === request) {
        const cancelled = result?.action === Share.dismissedAction;
        trackAppEvent(cancelled ? 'trip_share_cancelled' : 'trip_share_handoff');
        setStatus(cancelled ? 'Sharing cancelled.' : 'Float plan ready to share.');
      }
    } catch (error) {
      if (shareRequest.current !== request) return;
      if (error instanceof Error && error.name === 'AbortError') {
        trackAppEvent('trip_share_cancelled');
        setStatus('Sharing cancelled.');
      } else {
        trackAppEvent('trip_share_unavailable');
        setStatus('Sharing is unavailable. You can copy the float plan below.');
        setShareFallbackType('float-plan');
        setShareFallback(message);
      }
    } finally {
      if (shareRequest.current === request) {
        shareRequest.current = null;
        setSharePending(false);
      }
    }
  }

  async function shareTripLink() {
    if (shareRequest.current || !draftReady) return;
    if (!putIn?.id || !takeOut?.id) {
      setStatus('Choose a put-in and take-out before sharing this snapshot.');
      return;
    }
    if (tripTimingError(draftState.draft)) {
      validateForExport();
      return;
    }
    const launchAt = parseLocal(launch);
    if (!launchAt) {
      setStatus('Add a valid launch date and time before sharing this snapshot.');
      launchRef.current?.focus();
      return;
    }
    const launchLocal = localInput(launchAt);

    const request = {};
    shareRequest.current = request;
    setSharePending(true);
    setShareFallback(null);
    setStatus('');
    let message = '';
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      message = await tripSnapshotMessage({
        routeSlug: detail.river.slug,
        routeName: detail.river.name,
        putInId: putIn.id,
        putInName: putIn.name,
        takeOutId: takeOut.id,
        takeOutName: takeOut.name,
        launchLocal,
        timeZone,
      }, resolveWebUrl('/share/trip/'));
      if (shareRequest.current !== request) return;
      onAction?.('trip_share_link');
      const result = await Share.share({ title: `Trip plan - ${detail.river.name}`, message });
      if (shareRequest.current === request) {
        const cancelled = result?.action === Share.dismissedAction;
        trackAppEvent(cancelled ? 'trip_share_cancelled' : 'trip_share_handoff');
        setStatus(cancelled ? 'Sharing cancelled.' : 'Trip snapshot prepared.');
      }
    } catch (error) {
      if (shareRequest.current !== request) return;
      const cancelled = error instanceof Error && error.name === 'AbortError';
      trackAppEvent(cancelled ? 'trip_share_cancelled' : message ? 'trip_share_unavailable' : 'trip_share_failed');
      if (cancelled) setStatus('Sharing cancelled.');
      else if (!message) setStatus('This snapshot could not be prepared. Review the route and access points, then try again.');
      else {
        setStatus('Sharing is unavailable. Copy the snapshot below.');
        setShareFallbackType('trip-link');
        setShareFallback(message);
      }
    } finally {
      if (shareRequest.current === request) {
        shareRequest.current = null;
        setSharePending(false);
      }
    }
  }

  async function saveTrip() {
    setSaveError('');
    if (saveInProgress.current || offlineBusy || sharePending || closing || (!localOnly && !validateForExport())) return;
    saveInProgress.current = true;
    let persisted = false;
    setSavingPlan(true);
    try {
      if (!await draftSession.save(localOnly)) {
        trackAppEvent('trip_prepare_failed');
        setSaveError('Save the draft on this device before continuing.');
        return;
      }
      if (localOnly) {
        persisted = true;
        onClose(true);
        router.push('/trips');
        return;
      }
      const routeName = detail.river.reach && detail.river.reach.toLocaleLowerCase() !== detail.river.name.toLocaleLowerCase()
        ? `${detail.river.name} · ${detail.river.reach}` : detail.river.name;
      const plan = newTripPlan({ slug: detail.river.slug, name: routeName, putInId: putIn?.id || '', putInName: putIn?.name || '', takeOutId: takeOut?.id || '', takeOutName: takeOut?.name || '' });
      const checkInDate = parseLocal(checkIn);
      plan.preparation = {
        checkInLocal: checkInDate ? localInput(checkInDate) : '',
        groupSize: groupSize.trim() ? Number(groupSize) : null,
        boatDescription: boat.trim(),
        vehicleDescription: vehicle.trim(),
        note: sharedNote,
      };

      const date = parseLocal(launch);
      if (date) {
        const local = localInput(date);
        plan.date = local.slice(0, 10);
        plan.launch = local.slice(11, 16);
      }
      const end = parseLocal(expected);
      if (end) {
        const local = localInput(end);
        const returnDate = local.slice(0, 10);
        plan.expectedDate = returnDate === plan.date ? '' : returnDate;
        plan.expected = local.slice(11, 16);
      }
      const repo = tripSession();
      if (repo) {
        const id = await repo.savePlan(plan);
        persisted = true;
        trackAppEvent('trip_prepared');
        if (plan.date) trackAppEvent('decision_dated');
        onClose(true); router.push({ pathname: '/trips', params: { id } }); void repo.sync().catch(() => {});
      } else {
        const canReturn = await saveGuestTripForSignIn(plan, '/trips?');
        persisted = true;
        trackAppEvent('trip_guest_draft_saved');
        onClose(canReturn);
        if (canReturn) router.push('/account');
        else Alert.alert('Trip saved on this device', 'Open Account to sign in, then open Trips to find your plan.');
      }
    } catch (error) {
      if (!persisted) trackAppEvent('trip_prepare_failed');
      setSaveError(error instanceof Error ? error.message : 'Could not save this trip.');
    } finally {
      saveInProgress.current = false;
      setSavingPlan(false);
    }
  }

  return (
    <Modal visible={visible} animationType={reducedMotion ? "none" : "slide"} presentationStyle="pageSheet"
      statusBarTranslucent navigationBarTranslucent onRequestClose={() => void closeSheet()}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={styles.header}>
              <View style={styles.headerCopy}><Text style={styles.kicker}>{downloadOnly ? 'Download offline copy' : 'Plan trip'}</Text><Text accessibilityRole="header" style={styles.title}>{detail.river.name}</Text><Text style={styles.subtitle}>{putIn?.name ?? 'Put-in'} to {takeOut?.name ?? 'take-out'} · {distanceMiles ? `${Number(distanceMiles.toFixed(2))} mi` : 'distance unknown'}</Text></View>
              <Pressable onPress={() => void closeSheet()} disabled={closing || savingPlan} accessibilityState={{ disabled: closing || savingPlan, busy: closing }} style={styles.closeButton} accessibilityRole="button" accessibilityLabel={downloadOnly ? 'Close offline trip' : 'Close prepare trip'}><Text style={styles.close}>Close</Text></Pressable>
            </View>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never" keyboardShouldPersistTaps="handled">
              <TripDraftNotice state={draftState} session={draftSession} defaults={defaults} locked={closing || sharePending || calendarPending}
                onClose={() => onClose()} onReset={() => { editedReturn.current = false; setStatus(''); setShareFallback(null); }} />
              {exitWarning ? <Text accessibilityRole="alert" style={styles.status}>{exitWarning}</Text> : null}
              {detail.winter?.code === 'past' ? <Text accessibilityLiveRegion="polite" style={styles.status}>Today’s local paddle window has ended. Check the next outlook and review the proposed times before sharing.</Text> : null}
              {visible && offlineFirst ? <PrepareOfflineTrip detail={detail} putIn={putIn} takeOut={takeOut} draft={draftState.draft}
                ready={draftReady && !closing && !sharePending && !calendarPending} saveDraft={draftSession.save}
                busy={offlineBusy} setBusy={setOfflineBusy} registerCancellation={registerOfflineCancellation} /> : null}
              {downloadOnly ? (
                <ActionButton label="Edit trip details" detail="Add times, group notes or a float plan"
                  disabled={!draftReady || closing || offlineBusy} onPress={() => setEditingDetails(true)} />
              ) : <>
                <Text accessibilityRole="header" style={styles.sectionTitle}>Timing</Text>
                <Text style={styles.help}>Times use this device’s time zone. Review them before sharing. PaddleToday does not monitor the trip.</Text>
                <TripTimeField editable={visible && draftReady && !sharePending && !calendarPending && !closing} error={errorFor('launch')} label="Launch" manualLabel="Launch (YYYY-MM-DD HH:MM)" inputRef={launchRef} value={launch} onChange={setLaunch} onPick={pickLaunch} />
                <TripTimeField editable={visible && draftReady && !sharePending && !calendarPending && !closing} error={errorFor('expected')} label="Expected take-out" manualLabel="Expected take-out (YYYY-MM-DD HH:MM)" inputRef={expectedRef} value={expected} onChange={setExpected} />
                <TripTimeField editable={visible && draftReady && !sharePending && !calendarPending && !closing} error={errorFor('checkIn')} label="Check-in time" manualLabel="Check-in time (optional)" inputRef={checkInRef} value={checkIn} onChange={setCheckIn} optional />
                <Text style={styles.estimate}>{estimated ? `${compactPaddleTime(timeLabel) || estimated.max + ' min'} on the water, before shuttle or staging time.` : 'Planning estimate unavailable; confirm timing with the group.'}</Text>
                <Text accessibilityRole="header" style={styles.sectionTitle}>Group details</Text>
                <Field editable={draftReady && !sharePending && !closing} error={errorFor('groupSize')} label="Group size (optional)" inputRef={groupSizeRef} value={groupSize} onChangeText={setGroupSize} keyboardType="number-pad" />
                <AppButton label="Meeting, shuttle & headcount" variant="secondary" expanded={crewOpen}
                  icon={crewOpen ? 'chevron-up' : 'chevron-down'} onPress={() => setCrewOpen(value => !value)} />
                {crewOpen || size > 1 || crew.meeting || crew.driver || crew.confirmed ? (
                  <Text accessibilityLiveRegion="polite" style={styles.estimate}>{[crewProgress(crew),
                    !crewOpen && meetingLine(crew), !crewOpen && crew.driver?.trim() && 'Driver · ' + crew.driver.trim(),
                  ].filter(Boolean).join('\n')}</Text>
                ) : null}
                {crewOpen && <>
                  <Field editable={draftReady && !sharePending && !closing} label="Meeting place" maxLength={160} value={crew.meeting ?? ''}
                    onChangeText={meeting => draftSession.update({ meeting })} />
                  {!!crew.meeting?.trim() && <>
                    <Text style={styles.label}>Meet before launch</Text>
                    <View style={styles.choices}>{['15', '30', '60'].map(minutes =>
                      <AppButton key={minutes} label={minutes + ' min'} disabled={sharePending || closing}
                        variant={(crew.leadMinutes ?? '30') === minutes ? 'primary' : 'secondary'}
                        selected={(crew.leadMinutes ?? '30') === minutes} onPress={() => draftSession.update({ leadMinutes: minutes })} />)}
                    </View>
                    <Text style={styles.help}>{meetingLine(crew)}</Text>
                  </>}
                  <Field editable={draftReady && !sharePending && !closing} label="Shuttle driver" maxLength={100} value={crew.driver ?? ''}
                    onChangeText={driver => draftSession.update({ driver })} />
                  {size > 0 && <View style={styles.choices}>
                    <AppButton style={styles.reply} label="Undo" variant="secondary" disabled={!confirmed || sharePending || closing}
                      onPress={() => draftSession.update({ confirmed: String(confirmed - 1) })} />
                    <AppButton style={styles.reply} label="Add one" disabled={confirmed >= size || sharePending || closing}
                      onPress={() => draftSession.update({ confirmed: String(confirmed + 1) })} />
                  </View>}
                  <Text style={styles.help}>Count confirmed paddlers yourself, including you. Editing the plan resets this private count.</Text>
                </>}
                <AppButton label="Gear and vehicle" variant="secondary" expanded={gearOpen}
                  icon={gearOpen ? 'chevron-up' : 'chevron-down'} onPress={() => setGearOpen(!gearOpen)} />
                {gearOpen && <>
                <Field editable={draftReady && !sharePending && !closing} label="Boat / gear (optional)" value={boat} onChangeText={setBoat} />
                <Field editable={draftReady && !sharePending && !closing} label="Vehicle / shuttle (optional)" value={vehicle} onChangeText={setVehicle} />
                </>}
                <Field editable={draftReady && !sharePending && !closing} label="Note for your group (optional)" value={note} onChangeText={setNote} multiline />
                {visible && !offlineFirst ? <PrepareOfflineTrip detail={detail} putIn={putIn} takeOut={takeOut} draft={draftState.draft}
                  ready={draftReady && !closing && !sharePending && !calendarPending} saveDraft={draftSession.save}
                  busy={offlineBusy} setBusy={setOfflineBusy} registerCancellation={registerOfflineCancellation} /> : null}
                {validationError && !('field' in validationError) ? <Text accessibilityLiveRegion="polite" style={styles.status}>Review trip details. {validationError.message}</Text> : null}
                {status ? <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text> : null}
                {shareFallback ? (
                  <TextInput
                    accessibilityLabel={shareFallbackType === 'trip-link' ? 'Trip snapshot to copy' : 'Float plan to copy'}
                    value={shareFallback}
                    editable={false}
                    multiline
                    autoFocus
                    selectTextOnFocus
                    style={[styles.input, styles.multiline, { minHeight: 180, maxHeight: 240 }]}
                  />
                ) : null}
                <View style={styles.actions}>
                  <AppButton label="Calendar and navigation" variant="secondary" expanded={toolsOpen}
                    icon={toolsOpen ? 'chevron-up' : 'chevron-down'} onPress={() => setToolsOpen(!toolsOpen)} />
                  {toolsOpen && <>
                  <ActionButton disabled={!draftReady || closing || savingPlan} pending={calendarPending} pendingLabel="Checking calendar…" label="Add to calendar" detail="Save launch and take-out times" onPress={() => void exportCalendar()} />
                  {gpxUrl && <ActionButton disabled={!draftReady || closing || savingPlan} pending={gpxPending}
                    label={verifiedGpxUrl === gpxUrl ? 'Download GPX' : 'Check GPX availability'}
                    detail="Track your selected route in a map app" onPress={() => void exportGpx()} />}
                  </>}
                  <Text accessibilityRole="header" style={styles.sectionTitle}>Share with your group</Text>
                  <Text style={styles.help}>Both options send a fixed copy. The full plan includes your meeting point, driver, gear and group note. Send a new copy after edits.</Text>
                  <AppButton label={previewOpen ? 'Hide full plan' : 'Preview full plan'} variant="secondary"
                    disabled={!draftReady || closing || savingPlan || sharing} expanded={previewOpen}
                    onPress={() => { if (previewOpen || validateForExport()) setPreviewOpen(!previewOpen); }} />
                  {previewOpen && validation.ok && <Text selectable style={styles.preview}>{buildFloatPlanMessage(plan)}</Text>}
                  <ActionButton disabled={!draftReady || closing || savingPlan} pending={sharing} pendingLabel="Opening share sheet…" label="Send route & time" detail="A fixed copy of route, access, and launch time" onPress={() => void shareTripLink()} />
                  <ActionButton disabled={!draftReady || closing || savingPlan} pending={sharing} pendingLabel="Opening share sheet…" label="Send full plan" detail="Send timing and group details to your group" onPress={() => void shareFloatPlan()} />
                </View>
              </>}
              <Text style={styles.footer}>Confirm current gauge, weather, access, hazards, and an offline check-in plan before launching.</Text>
            </ScrollView>
            {!downloadOnly && <View style={styles.saveBar}>
              {validationError && 'field' in validationError ? <Text accessibilityLiveRegion="polite" style={styles.status}>Review trip details. {validationError.message}</Text> : null}
              {saveError ? <Text accessibilityLiveRegion="polite" style={styles.status}>{saveError}</Text> : null}
              <ActionButton primary label={localOnly ? 'Save draft in Trips' : tripSession() ? 'Save trip' : 'Save and sign in'}
                detail={localOnly ? 'On this phone only' : tripSession() ? 'Open in My trips' : 'Close to keep a draft on this device.'}
                disabled={!draftReady || closing || sharing || calendarPending || gpxPending || offlineBusy}
                pending={savingPlan} pendingLabel="Saving trip…" onPress={() => void saveTrip()} />
            </View>}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function Field({ label, maxLength, multiline, keyboardType, value, onChangeText, inputRef, editable = true, error }: { error?: string; maxLength?: number; editable?: boolean; inputRef?: RefObject<TextInput | null>; label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; keyboardType?: 'number-pad' }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput maxLength={maxLength} editable={editable} ref={inputRef} accessibilityLabel={label} aria-invalid={Boolean(error)} accessibilityHint={error} value={value} onChangeText={onChangeText} multiline={multiline} keyboardType={keyboardType} placeholderTextColor={colors.textMuted} style={[styles.input, multiline ? styles.multiline : null]} />{error ? <Text accessibilityLiveRegion="polite" style={styles.status}>{error}</Text> : null}</View>;
}

function ActionButton({ label, detail, onPress, primary, pending = false, pendingLabel = 'Checking GPX…', disabled = false }: { disabled?: boolean; pending?: boolean; pendingLabel?: string; label: string; detail: string; onPress: () => void; primary?: boolean }) {
  const styles = useThemedStyles(createStyles);
  return <Pressable style={[styles.actionButton, primary ? styles.actionButtonPrimary : null]} disabled={disabled || pending} aria-busy={pending} accessibilityState={{ disabled: disabled || pending, busy: pending }} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={detail}><Text style={[styles.actionLabel, primary ? styles.actionLabelPrimary : null]}>{pending ? pendingLabel : label}</Text><Text style={[styles.actionDetail, primary ? styles.actionDetailPrimary : null]}>{detail}</Text></Pressable>;
}

function defaultTimes(durationMinutes: number | undefined, windowEnded: boolean) {
  const launchDate = suggestedLaunch(new Date(), windowEnded);
  if (!durationMinutes) return { launch: localInput(launchDate), expected: '', checkIn: '' };
  const expectedDate = new Date(launchDate.getTime() + Math.max(60, durationMinutes + 60) * 60 * 1000);
  return { launch: localInput(launchDate), expected: localInput(expectedDate), checkIn: localInput(new Date(expectedDate.getTime() + 30 * 60 * 1000)) };
}

function buildPlan(detail: RiverDetailApiResult, putIn: RiverAccessPoint | undefined, takeOut: RiverAccessPoint | undefined, distanceMiles: number | null, timeLabel: string | null, launch: string, expected: string, checkIn: string, groupSize: string, boat: string, vehicle: string, note: string): TripPlanInput {
  return { routeSlug: detail.river.slug, riverName: detail.river.name, reach: detail.river.reach, routeUrl: `https://paddletoday.com/rivers/${encodeURIComponent(detail.river.slug)}/?putin=${encodeURIComponent(putIn?.id ?? '')}&takeout=${encodeURIComponent(takeOut?.id ?? '')}`, putIn: pointForPlan(putIn), takeOut: pointForPlan(takeOut), distanceMiles, estimatedPaddleTime: timeLabel, launchAt: parseLocal(launch), expectedTakeOutAt: parseLocal(expected), checkInAt: parseLocal(checkIn), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, groupSize: groupSize.trim() ? Number(groupSize) : null, boatDescription: boat || null, vehicleDescription: vehicle || null, note: note || null };
}

function pointForPlan(point: RiverAccessPoint | undefined) { return { id: point?.id, name: point?.name ?? 'Access point', latitude: point?.latitude ?? 0, longitude: point?.longitude ?? 0 }; }
function validate(plan: TripPlanInput, timing: ReturnType<typeof tripTimingError>) {
  if (timing) return { ok: false as const, ...timing };
  if (plan.groupSize !== null && plan.groupSize !== undefined && (!Number.isInteger(plan.groupSize) || plan.groupSize < 1 || plan.groupSize > 100)) return { ok: false as const, field: 'groupSize' as const, message: 'Group size must be a whole number from 1 to 100.' };
  if (!plan.putIn.id || !plan.takeOut.id) return { ok: false as const, message: 'Choose mapped access points before exporting.' };
  return { ok: true as const };
}
function hasCoordinates(point: RiverAccessPoint): point is RiverAccessPoint & { latitude: number; longitude: number } { return Number.isFinite(point.latitude) && Number.isFinite(point.longitude); }

const createStyles = (colors: AppColors) => StyleSheet.create({
  closeButton: { maxWidth: '40%', minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1 },
  saveBar: { padding: spacing.sm, gap: spacing.xs, borderTopWidth: 1, borderColor: colors.border },
  reply: { flexBasis: 120, flexGrow: 1 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  preview: { color: colors.text, fontSize: 14, lineHeight: 20, padding: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md },
  screen: { flex: 1, backgroundColor: colors.canvas }, header: { width: '100%', maxWidth: 640, alignSelf: 'center', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface }, headerCopy: { flex: 1, gap: 3 }, kicker: { color: colors.accent, fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1 }, title: { color: colors.text, fontSize: 22, fontWeight: '900' }, subtitle: { color: colors.textMuted, fontSize: 12 }, close: { color: colors.accent, fontWeight: '900', padding: spacing.xs }, content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xl * 2 }, sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '900', marginTop: spacing.sm }, help: { color: colors.textMuted, fontSize: 14, lineHeight: 20 }, field: { gap: 4 }, label: { color: colors.text, fontSize: 13, fontWeight: '700' }, input: { minHeight: 48, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong, paddingHorizontal: spacing.sm, color: colors.text, fontSize: 14 }, multiline: { minHeight: 72, paddingTop: spacing.sm, textAlignVertical: 'top' }, estimate: { color: colors.accentDeep, backgroundColor: colors.accentSoft, borderRadius: radius.sm, padding: spacing.sm, fontSize: 12, lineHeight: 17 }, status: { color: colors.noGo, fontSize: 14, fontWeight: '800' }, actions: { gap: spacing.sm, marginTop: spacing.sm }, actionButton: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, gap: 3 }, actionButtonPrimary: { backgroundColor: colors.accent, borderColor: colors.accent }, actionLabel: { color: colors.text, fontSize: 14, fontWeight: '900' }, actionLabelPrimary: { color: colors.onAccent }, actionDetail: { color: colors.textMuted, fontSize: 12 }, actionDetailPrimary: { color: colors.onAccent }, footer: { color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: spacing.sm },
});
