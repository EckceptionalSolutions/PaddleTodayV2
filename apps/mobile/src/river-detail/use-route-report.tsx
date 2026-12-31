import * as ImagePicker from 'expo-image-picker';
import { validateRouteReport } from '../lib/route-report-validation';
import { submissionFailureMessage } from '../lib/submission-results';
import { type CreateRouteContributionRequest, type RiverDetailApiResult } from '@paddletoday/api-contract';
import { useEffect, useRef, useState } from 'react';
import { useCreateRouteContributionMutation, type useRouteCommunityQuery } from '../api/queries';
import { RouteReportSheet, type SelectedReportPhoto } from '../components/route-report-sheet';
import { captureAppException, trackAppEvent } from '../lib/observability';
import { normalizeReportPhotoBatch, ROUTE_REPORT_MAX_PHOTOS } from '../lib/report-photos';
import { useAlertPreferences } from '../providers/alert-preferences-provider';

export function useRouteReport(
  detail: RiverDetailApiResult | null, communityQuery: ReturnType<typeof useRouteCommunityQuery>,
  reportSheetVisible: boolean, setReportSheetVisible: (visible: boolean) => void,
) {
  const riverSlug = detail?.river.slug ?? '';
  const { email: storedEmail, setEmail } = useAlertPreferences();
  const createContributionMutation = useCreateRouteContributionMutation();
  const [reportName, setReportName] = useState('');
  const [reportEmail, setReportEmail] = useState(storedEmail);
  const [reportContactBaseline, setReportContactBaseline] = useState({ name: '', email: storedEmail });
  const [reportDate, setReportDate] = useState('');
  const [reportSentiment, setReportSentiment] = useState<CreateRouteContributionRequest['tripSentiment']>('');
  const [reportWaterLevel, setReportWaterLevel] = useState<NonNullable<CreateRouteContributionRequest['scoringOutcome']>['observedWaterLevel'] | ''>('');
  const [reportCompletion, setReportCompletion] = useState<NonNullable<CreateRouteContributionRequest['scoringOutcome']>['tripCompletion'] | ''>('');
  const [reportVerdict, setReportVerdict] = useState<NonNullable<CreateRouteContributionRequest['scoringOutcome']>['overallVerdict'] | ''>('');
  const [reportText, setReportText] = useState('');
  const [reportNotes, setReportNotes] = useState('');
  const [reportPhotos, setReportPhotos] = useState<SelectedReportPhoto[]>([]);
  const [reportPhotoRights, setReportPhotoRights] = useState(false);
  const [reportConsent, setReportConsent] = useState(false);
  const [reportStatus, setReportStatus] = useState('');
  const [photoStatus, setPhotoStatus] = useState('');
  const [reportValidationAttempted, setReportValidationAttempted] = useState(false);
  const reportValidationError = validateRouteReport({ name: reportName, email: reportEmail, tripDate: reportDate, report: reportText,
    photoCount: reportPhotos.length, waterLevel: reportWaterLevel, completion: reportCompletion, verdict: reportVerdict,
    consent: reportConsent, rights: reportPhotoRights });
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const reportSubmissionInFlight = useRef(false);
  const [reportPickingPhotos, setReportPickingPhotos] = useState(false);
  const hasReportChanges = reportName !== reportContactBaseline.name || reportEmail !== reportContactBaseline.email
    || [reportDate, reportSentiment, reportWaterLevel, reportCompletion, reportVerdict, reportText, reportNotes].some(value => Boolean(value?.trim()))
    || reportPhotos.length > 0 || reportPhotoRights || reportConsent;
  const reportPickerInFlight = useRef(false);
  useEffect(() => {
    if (hasReportChanges) setReportStatus('');
  }, [hasReportChanges]);
  useEffect(() => {
    if (!reportEmail) {
      setReportEmail(storedEmail);
      setReportContactBaseline(current => ({ ...current, email: storedEmail }));
    }
  }, [storedEmail]);

  async function pickReportPhotos() {
    if (reportPickerInFlight.current || reportSubmissionInFlight.current) return;
    const remainingSlots = ROUTE_REPORT_MAX_PHOTOS - reportPhotos.length;
    if (remainingSlots <= 0) {
      setPhotoStatus(`You can attach up to ${ROUTE_REPORT_MAX_PHOTOS} photos per report.`);
      return;
    }

    reportPickerInFlight.current = true;
    setReportPickingPhotos(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setPhotoStatus('Photo access is off. You can still send a text-only report, or enable photos in system settings.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        allowsMultipleSelection: true,
        base64: true,
        mediaTypes: ['images'],
        orderedSelection: true,
        quality: 0.82,
        selectionLimit: remainingSlots,
      });

      if (result.canceled) {
        return;
      }

      const { selected, skipped } = await normalizeReportPhotoBatch(result.assets, remainingSlots);

      if (selected.length > 0) {
        setReportPhotos((current) => [...current, ...selected].slice(0, ROUTE_REPORT_MAX_PHOTOS));
        setPhotoStatus(
          skipped > 0
            ? `Added ${selected.length} photo${selected.length === 1 ? '' : 's'}. Some photos could not be added.`
            : `Added ${selected.length} photo${selected.length === 1 ? '' : 's'}.`
        );
      } else if (skipped > 0) {
        setPhotoStatus('Those photos could not be added.');
      }
    } catch {
      setPhotoStatus('Photos could not be opened. You can still send a text-only report.');
    } finally {
      reportPickerInFlight.current = false;
      setReportPickingPhotos(false);
    }
  }

  function removeReportPhoto(id: string) {
    if (reportSubmissionInFlight.current) return;
    setPhotoStatus('');
    setReportPhotos((current) => current.filter((photo) => photo.id !== id));
  }

  async function submitRouteReport() {
    if (!detail || reportSubmissionInFlight.current || reportPickerInFlight.current) return;
    const contributorName = reportName.trim();
    const contributorEmail = reportEmail.trim().toLowerCase();
    const tripReport = reportText.trim();

    setReportValidationAttempted(true);
    if (reportValidationError) {
      setReportStatus('');
      return reportValidationError.field;
    }
    // Keep the API payload narrowed to actual choices after field validation.
    if (!reportWaterLevel || !reportCompletion || !reportVerdict) return;

    reportSubmissionInFlight.current = true;
    setReportSubmitting(true);
    try {
      setPhotoStatus('');
      setReportStatus('');
      trackAppEvent('route_report_submitted', {
        slug: riverSlug,
        hasPhotos: reportPhotos.length > 0,
        photoCount: reportPhotos.length,
      });
      await setEmail(contributorEmail);
      await createContributionMutation.mutateAsync({
        riverSlug,
        contributorName,
        contributorEmail,
        tripDate: reportDate.trim(),
        tripSentiment: reportSentiment,
        tripReport,
        notes: reportNotes.trim(),
        scoringOutcome: {
          schemaVersion: 1,
          ...(detail?.generatedAt ? { decisionCapturedAt: detail.generatedAt } : {}),
          ...(typeof detail?.score === 'number' ? { appScore: detail.score } : {}),
          ...(detail?.rating ? { appRating: detail.rating } : {}),
          ...(typeof detail?.confidence.score === 'number' ? { appConfidence: detail.confidence.score } : {}),
          ...(detail?.readiness?.status ? { appReadiness: detail.readiness.status } : {}),
          ...(detail?.river.profile.thresholdModel ? { thresholdModel: detail.river.profile.thresholdModel } : {}),
          ...(detail?.river.profile.thresholdSourceStrength ? { thresholdSourceStrength: detail.river.profile.thresholdSourceStrength } : {}),
          ...(typeof detail?.gauge?.current === 'number' ? { gaugeValue: detail.gauge.current } : {}),
          ...(detail?.gauge?.unit ? { gaugeUnit: detail.gauge.unit } : {}),
          ...(detail?.gauge?.trend ? { gaugeTrend: detail.gauge.trend } : {}),
          observedWaterLevel: reportWaterLevel,
          tripCompletion: reportCompletion,
          overallVerdict: reportVerdict,
        },
        reviewConsent: reportConsent,
        rightsConfirmed: reportPhotos.length > 0 ? reportPhotoRights : false,
        files: reportPhotos.map((photo) => ({
          name: photo.name,
          type: photo.type,
          size: photo.size,
          dataUrl: photo.dataUrl,
        })),
      });
      setReportText('');
      setReportNotes('');
      setReportDate('');
      setReportSentiment('');
      setReportWaterLevel('');
      setReportCompletion('');
      setReportVerdict('');
      setReportPhotos([]);
      setReportPhotoRights(false);
      setReportConsent(false);
      setReportEmail(contributorEmail);
      setReportContactBaseline({ name: reportName, email: contributorEmail });
      setReportValidationAttempted(false);
      setReportStatus('Thank you. Your report was sent for review.');
      void communityQuery.refetch();
    } catch (error) {
      captureAppException(error, {
        name: 'route_report_failed',
        extra: {
          slug: riverSlug,
          hasPhotos: reportPhotos.length > 0,
          photoCount: reportPhotos.length,
        },
      });
      setReportStatus(submissionFailureMessage(error, 'Could not send this report. Your entries and photos are still here; please try again.'));
    } finally {
      reportSubmissionInFlight.current = false;
      setReportSubmitting(false);
    }
  }

  const reportSheet = (
    <RouteReportSheet
      routeName={detail?.river.name}
      validationError={reportValidationAttempted ? reportValidationError : null}
      visible={reportSheetVisible}
      name={reportName}
      email={reportEmail}
      tripDate={reportDate}
      sentiment={reportSentiment}
      observedWaterLevel={reportWaterLevel}
      tripCompletion={reportCompletion}
      overallVerdict={reportVerdict}
      report={reportText}
      notes={reportNotes}
      photos={reportPhotos}
      maxPhotos={ROUTE_REPORT_MAX_PHOTOS}
      photoRightsConfirmed={reportPhotoRights}
      contactConsentConfirmed={reportConsent}
      isSubmitting={reportSubmitting}
      isPickingPhotos={reportPickingPhotos}
      photoStatus={photoStatus}
      status={reportStatus}
      onClose={() => setReportSheetVisible(false)}
      onNameChange={setReportName}
      onEmailChange={setReportEmail}
      onTripDateChange={setReportDate}
      onSentimentChange={setReportSentiment}
      onObservedWaterLevelChange={setReportWaterLevel}
      onTripCompletionChange={setReportCompletion}
      onOverallVerdictChange={setReportVerdict}
      onReportChange={setReportText}
      onNotesChange={setReportNotes}
      onPickPhotos={() => void pickReportPhotos()}
      onRemovePhoto={removeReportPhoto}
      onTogglePhotoRights={() => setReportPhotoRights((current) => !current)}
      onToggleContactConsent={() => setReportConsent((current) => !current)}
      onSubmit={submitRouteReport}
    />
  );
  return { reportSheet, hasReportChanges, reportSubmitting };
}
