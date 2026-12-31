import { AlertPreferencesNotice } from '../components/alert-preferences-notice';
import { FormExitGuard } from '../components/form-exit-guard';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { CharacterCount } from '../components/character-count';
import { AppButton } from '../components/app-button';
import { openDeviceSettings } from '../lib/external-links';
import { submissionFailureMessage } from '../lib/submission-results';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCreateRouteContributionMutation, useRiverDetailQuery } from '../api/queries';
import { AppErrorState, AppLoadingState } from '../components/app-state';
import { BoardHeader } from '../components/board-design';
import { androidBottomInset } from '../lib/safe-area';
import type { SelectedReportPhoto } from '../components/route-report-sheet';
import { isValidEmailAddress } from '../lib/alerts';
import { captureAppException, trackAppEvent } from '../lib/observability';
import {
  normalizeReportPhotoBatch,
  ROUTE_REPORT_MAX_PHOTOS,
} from '../lib/report-photos';
import { useAlertPreferences } from '../providers/alert-preferences-provider';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { selectionKeyboardProps } from '../lib/selection-keyboard';

type PhotoValidationField = 'photos' | 'name' | 'email' | 'rights' | 'contact';
const SENT = 'Thank you. Your photos were sent for review.';
const PHOTO_FORM_GUIDANCE = 'Photos are reviewed before they appear publicly.';

export default function ContributePhotoScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const focusScrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (focusScrollTimer.current !== null) clearTimeout(focusScrollTimer.current);
    focusScrollTimer.current = null;
  }, [reducedMotion]);
  const params = useLocalSearchParams<{ slug?: string | string[] }>();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView | null>(null);
  const nameInput = useRef<TextInput | null>(null);
  const emailInput = useRef<TextInput | null>(null);
  const submissionInFlight = useRef(false);
  const pickerInFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [pickingPhotos, setPickingPhotos] = useState(false);
  const [photoStatus, setPhotoStatus] = useState('');
  const [blockedPermission, setBlockedPermission] = useState<'camera' | 'library' | null>(null);
  const formPanelOffset = useRef(0);
  const inputOffsets = useRef<Record<string, number>>({});
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug ?? '';
  const detailQuery = useRiverDetailQuery(slug);
  const createContributionMutation = useCreateRouteContributionMutation();
  const { email: storedEmail, setEmail } = useAlertPreferences();
  const [name, setName] = useState('');
  const [email, setEmailDraft] = useState(storedEmail);
  const [initialEmail, setInitialEmail] = useState(storedEmail);
  const [caption, setCaption] = useState('');
  const [photos, setPhotos] = useState<SelectedReportPhoto[]>([]);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [contactConsent, setContactConsent] = useState(false);
  const [status, setStatus] = useState(PHOTO_FORM_GUIDANCE);
  const [validation, setValidation] = useState<PhotoValidationField | null>(null);
  const validationErrors = {
    photos: photos.length === 0 ? 'Add at least one route photo.' : '',
    name: name.trim().length < 2 ? 'Add your name or paddling handle.' : '',
    email: !isValidEmailAddress(email.trim()) ? 'Enter a valid email address for follow-up questions.' : '',
    rights: !rightsConfirmed ? 'Confirm that you own or have permission to share these photos.' : '',
    contact: !contactConsent ? "Confirm that it's okay to contact you about this contribution." : '',
  };
  const consentError = validation === 'rights' || validation === 'contact' ? validationErrors[validation] : '';
  const submitError = !submitting && status !== SENT && status !== PHOTO_FORM_GUIDANCE ? status : '';
  function showValidation(field: PhotoValidationField) {
    if (field === 'photos') scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
    setValidation(field);
    setStatus(PHOTO_FORM_GUIDANCE);
  }

  const detail = detailQuery.data?.result ?? null;

  useEffect(() => {
    if (!email) {
      setEmailDraft(storedEmail);
      setInitialEmail(storedEmail);
    }
  }, [storedEmail]);

  if (!slug) {
    return <AppErrorState title="Route is missing" body="Open photo contribution from a route." />;
  }

  if (detailQuery.isPending && !detail) {
    return <AppLoadingState title="Loading route" body="Loading the photo form." />;
  }

  if (detailQuery.isError && !detail) {
    return (
      <AppErrorState
        title="This route did not load"
        body="Check your connection, then try again."
        retrying={detailQuery.isFetching}
        onRetry={() => detailQuery.refetch()}
      />
    );
  }

  if (!detail) {
    return null;
  }

  async function pickPhotos(source: 'camera' | 'library') {
    if (pickerInFlight.current || submissionInFlight.current) return;
    const remainingSlots = ROUTE_REPORT_MAX_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setPhotoStatus(`You can attach up to ${ROUTE_REPORT_MAX_PHOTOS} photos.`);
      return;
    }

    pickerInFlight.current = true;
    setPickingPhotos(true);
    setPhotoStatus('');
    setBlockedPermission(null);
    try {
      const permission = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        setPhotoStatus(source === 'camera'
          ? 'Camera access is off. You can still choose photos from your library.'
          : 'Photo library access is off. You can still take a new photo if camera access is enabled.');
        if (!permission.canAskAgain) setBlockedPermission(source);
        return;
      }

      const result = source === 'camera'
          ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.82,
          })
          : await ImagePicker.launchImageLibraryAsync({
            allowsMultipleSelection: true,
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
        setStatus(PHOTO_FORM_GUIDANCE);
        setPhotos((current) => [...current, ...selected].slice(0, ROUTE_REPORT_MAX_PHOTOS));
        setPhotoStatus(skipped > 0 ? 'Some photos could not be added.' : '');
      } else if (skipped > 0) {
        setPhotoStatus('Those photos could not be added.');
      }
    } catch {
      setPhotoStatus(source === 'camera' ? 'The camera could not be opened.' : 'Photos could not be opened.');
    } finally {
      pickerInFlight.current = false;
      setPickingPhotos(false);
    }
  }

  function removePhoto(id: string) {
    if (submissionInFlight.current) return;
    setPhotoStatus('');
    setPhotos((current) => current.filter((photo) => photo.id !== id));
  }

  async function submitPhotos() {
    if (submissionInFlight.current || pickerInFlight.current) return;
    const contributorName = name.trim();
    const contributorEmail = email.trim().toLowerCase();
    const cleanCaption = caption.trim();

    if (photos.length === 0) {
      showValidation('photos');
      return;
    }

    if (contributorName.length < 2) {
      showValidation('name');
      nameInput.current?.focus();
      return;
    }

    if (!isValidEmailAddress(contributorEmail)) {
      showValidation('email');
      emailInput.current?.focus();
      return;
    }

    if (!rightsConfirmed) {
      showValidation('rights');
      return;
    }

    if (!contactConsent) {
      showValidation('contact');
      return;
    }

    setValidation(null);
    submissionInFlight.current = true;
    setSubmitting(true);
    try {
      setStatus('Sending photos...');
      trackAppEvent('route_photo_contribution_submitted', {
        slug,
        photoCount: photos.length,
      });
      await setEmail(contributorEmail);
      await createContributionMutation.mutateAsync({
        riverSlug: slug,
        contributorName,
        contributorEmail,
        tripDate: '',
        tripSentiment: '',
        tripReport: cleanCaption || 'Route photo contribution.',
        notes: cleanCaption,
        reviewConsent: contactConsent,
        rightsConfirmed,
        files: photos.map((photo) => ({
          name: photo.name,
          type: photo.type,
          size: photo.size,
          dataUrl: photo.dataUrl,
        })),
      });
      setStatus(SENT);
      if (focusScrollTimer.current !== null) clearTimeout(focusScrollTimer.current);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      setPhotos([]);
      setPhotoStatus('');
      setBlockedPermission(null);
      setCaption('');
      setName('');
      setEmailDraft(contributorEmail);
      setInitialEmail(contributorEmail);
      setRightsConfirmed(false);
      setContactConsent(false);
    } catch (error) {
      captureAppException(error, {
        name: 'route_photo_contribution_failed',
        extra: { slug, photoCount: photos.length },
      });
      setStatus(submissionFailureMessage(error, 'Could not send these photos. Your entries and photos are still here; please try again.'));
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  }

  const photoLimitReached = photos.length >= ROUTE_REPORT_MAX_PHOTOS;
  const keyboardBottomPadding = spacing.xl + androidBottomInset(insets.bottom);

  return (
    <>
      <Stack.Screen options={{ title: 'Contribute photos' }} />
      <FormExitGuard title="Leave photo contribution?" busy={submitting}
        hasChanges={photos.length > 0 || Boolean(name.trim() || caption.trim()) || email !== initialEmail || rightsConfirmed || contactConsent} />
      <KeyboardAvoidingView
        style={styles.keyboardWrap}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.screen}
          contentContainerStyle={[styles.content, { paddingBottom: keyboardBottomPadding }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'web' ? 'none' : Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        >
          <BoardHeader title={detail.river.name} subtitle={detail.river.reach} />
          <AlertPreferencesNotice />
          {status === SENT ? <View style={styles.receipt} accessibilityLiveRegion="polite">
            <MaterialCommunityIcons name="check-circle-outline" color={colors.accent} size={24} accessible={false} />
            <Text style={styles.receiptText}>{SENT}</Text>
          </View> : null}
          <View style={styles.panel}>
            <View style={styles.panelTitle}>
              <Text accessibilityRole="header" style={styles.title}>Add route photos</Text>
              <Text accessibilityLiveRegion="polite" style={styles.photoCount}>{photos.length}/{ROUTE_REPORT_MAX_PHOTOS} attached</Text>
            </View>
            <Text style={styles.body}>Show a landing, obstacle or stretch of river. {PHOTO_FORM_GUIDANCE}</Text>
            <View style={styles.actionRow}>
              <Pressable
                style={[styles.sourceButton, photoLimitReached || pickingPhotos || submitting ? styles.disabledButton : null]}
                disabled={photoLimitReached || pickingPhotos || submitting}
                accessibilityRole="button"
                accessibilityLabel="Take photo"
                onPress={() => void pickPhotos('camera')}
              >
                <MaterialCommunityIcons name="camera" color={colors.onAccent} size={18} />
                <Text style={styles.sourceButtonText}>Take photo</Text>
              </Pressable>
              <Pressable
                style={[styles.sourceButtonSecondary, photoLimitReached || pickingPhotos || submitting ? styles.disabledButton : null]}
                disabled={photoLimitReached || pickingPhotos || submitting}
                accessibilityRole="button"
                accessibilityLabel="Upload photos"
                onPress={() => void pickPhotos('library')}
              >
                <MaterialCommunityIcons name="image-multiple" color={colors.accent} size={18} />
                <Text style={styles.sourceButtonSecondaryText}>Upload</Text>
              </Pressable>
            </View>

            {photoStatus ? <Text accessibilityLiveRegion="polite" role="status" style={styles.photoStatus}>{photoStatus}</Text> : null}
            {blockedPermission ? (
              <View style={styles.permissionRecovery}>
                <Text style={styles.body}>Enable {blockedPermission === 'camera' ? 'camera' : 'photo library'} access in app settings, then try again.</Text>
                <AppButton label="Open app settings" variant="secondary" icon="cog-outline"
                  disabled={pickingPhotos || submitting} style={{ minHeight: 48 }} onPress={() => void openDeviceSettings()} />
              </View>
            ) : null}
            {validation === 'photos' && validationErrors.photos ? <Text style={styles.fieldError} accessibilityLiveRegion="polite">{validationErrors.photos}</Text> : null}
            {photos.length > 0 ? (
              <View style={styles.photoStrip}>
                {photos.map((photo) => (
                  <View key={photo.id} style={[styles.photoThumbCard, photos.length === 1 && styles.single]}>
                    <Image source={{ uri: photo.uri }} accessibilityLabel={photo.name} style={[styles.photoThumb, photos.length === 1 && styles.feature]} resizeMode="contain" />
                    <Pressable
                      style={styles.removeButton}
                      onPress={() => removePhoto(photo.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${photo.name}`}
                      disabled={submitting}
                    >
                      <MaterialCommunityIcons name="trash-can-outline" color={colors.accentDeep} size={17} accessible={false} />
                      <Text style={styles.removeButtonText}>Remove</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          <View style={styles.panel} onLayout={(event) => {
            formPanelOffset.current = event.nativeEvent.layout.y;
          }}>
            <Text accessibilityRole="header" style={styles.title}>Photo details</Text>
            <Text style={styles.fieldLabel}>Photo caption (optional)</Text>
            <TextInput
              autoCapitalize="sentences"
              multiline
              placeholder="What did you see, and when?"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.captionInput]}
              value={caption}
              accessibilityLabel="Photo caption (optional)"
              accessibilityHint="Up to 1200 characters."
              maxLength={1200}
              editable={!submitting}
              onChangeText={setCaption}
              onFocus={() => scrollFocusedInputIntoView('caption')}
              onLayout={(event) => recordInputOffset('caption', event)}
              textAlignVertical="top"
            />
            <CharacterCount value={caption} limit={1200} />
            <Text style={styles.fieldLabel}>Name or paddling handle *</Text>
            <TextInput
              autoCapitalize="words"
              placeholder="Name or paddling handle"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={name}
              ref={nameInput}
              accessibilityLabel="Name or paddling handle"
              aria-invalid={validation === 'name' && Boolean(validationErrors.name)}
              accessibilityHint="Required field. Up to 120 characters."
              maxLength={120}
              aria-required
              editable={!submitting}
              onChangeText={setName}
              onFocus={() => scrollFocusedInputIntoView('name')}
              onLayout={(event) => recordInputOffset('name', event)}
            />
            <CharacterCount value={name} limit={120} />
            {validation === 'name' && validationErrors.name ? <Text style={styles.fieldError} accessibilityLiveRegion="polite">{validationErrors.name}</Text> : null}
            <Text style={styles.fieldLabel}>Email for follow-up questions *</Text>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="you@example.com"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={email}
              ref={emailInput}
              accessibilityLabel="Email for follow-up questions"
              aria-invalid={validation === 'email' && Boolean(validationErrors.email)}
              accessibilityHint="Required field. Up to 160 characters."
              maxLength={160}
              aria-required
              editable={!submitting}
              onChangeText={setEmailDraft}
              onFocus={() => scrollFocusedInputIntoView('email')}
              onLayout={(event) => recordInputOffset('email', event)}
            />
            <CharacterCount value={email} limit={160} />
            {validation === 'email' && validationErrors.email ? <Text style={styles.fieldError} accessibilityLiveRegion="polite">{validationErrors.email}</Text> : null}

            <Text accessibilityRole="header" style={styles.consentTitle}>Permissions</Text>
            <ConsentRow
              checked={rightsConfirmed}
              disabled={submitting}
              label="I own these photos or have permission to share them."
              onPress={() => setRightsConfirmed((current) => !current)}
            />
            <ConsentRow
              checked={contactConsent}
              disabled={submitting}
              label="I agree to follow-up questions."
              onPress={() => setContactConsent((current) => !current)}
            />

            <Pressable
              style={[styles.submitButton, submitting || pickingPhotos ? styles.disabledButton : null]}
              disabled={submitting || pickingPhotos}
              accessibilityRole="button"
              aria-busy={submitting}
              accessibilityState={{ disabled: submitting || pickingPhotos, busy: submitting }}
              onPress={() => void submitPhotos()}
            >
              <Text style={styles.submitButtonText}>
                {submitting ? 'Sending...' : pickingPhotos ? 'Preparing photos...' : 'Submit photos'}
              </Text>
            </Pressable>
            {consentError || submitError ? <Text accessibilityRole="alert" style={styles.fieldError}>{consentError || submitError}</Text> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );

  function recordInputOffset(key: string, event: LayoutChangeEvent) {
    inputOffsets.current[key] = event.nativeEvent.layout.y;
  }

  function scrollFocusedInputIntoView(key: string) {
    if (focusScrollTimer.current !== null) clearTimeout(focusScrollTimer.current);
    const fieldOffset = formPanelOffset.current + (inputOffsets.current[key] ?? 0);
    const targetY = Math.max(0, fieldOffset - 80);
    focusScrollTimer.current = setTimeout(() => {
      focusScrollTimer.current = null;
      scrollRef.current?.scrollTo({ y: targetY, animated: !reducedMotion });
    }, 80);
  }
}

function ConsentRow({
  checked,
  disabled,
  label,
  onPress,
}: {
  checked: boolean;
  disabled: boolean;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      style={styles.consentRow}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      {...selectionKeyboardProps(onPress, disabled)}
    >
      <View style={[styles.checkbox, checked ? styles.checkboxChecked : null]}>
        {checked ? <MaterialCommunityIcons name="check" color={colors.onAccent} size={15} /> : null}
      </View>
      <Text style={styles.consentText}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  keyboardWrap: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: spacing.md,
  },
  panel: {
    marginHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.lg,
    gap: spacing.md,
  },
  panelTitle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  title: { color: colors.text, fontSize: 17, lineHeight: 23, fontWeight: '800' },
  consentTitle: { color: colors.accentDeep, fontSize: 16, fontWeight: '800', borderTopColor: colors.border, borderTopWidth: 1, paddingTop: spacing.md },
  receipt: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, marginHorizontal: spacing.md, backgroundColor: colors.accentSoft, borderRadius: radius.md },
  receiptText: { color: colors.accentDeep, fontSize: 15, lineHeight: 21, fontWeight: '700', flex: 1 },
  body: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  sourceButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  sourceButtonText: {
    flexShrink: 1,
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '900',
  },
  sourceButtonSecondary: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  sourceButtonSecondaryText: {
    flexShrink: 1,
    color: colors.accent,
    fontSize: 13,
    fontWeight: '900',
  },
  disabledButton: {
    opacity: 0.62,
  },
  photoCount: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  photoStatus: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
  },
  permissionRecovery: {
    gap: spacing.sm,
  },
  photoStrip: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  photoThumbCard: { width: '48%', gap: spacing.xs },
  single: { width: '100%' },
  photoThumb: { width: '100%', height: 110, borderRadius: radius.md, backgroundColor: colors.canvasMuted },
  feature: { height: 180 },
  removeButton: {
    minHeight: 44, alignSelf: 'center', paddingHorizontal: spacing.sm, flexDirection: 'row',
    gap: spacing.xs, alignItems: 'center', justifyContent: 'center',
  },
  removeButtonText: { color: colors.accentDeep, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  fieldError: { color: colors.noGo, fontSize: 13, lineHeight: 18, marginTop: -spacing.sm },
  fieldLabel: { color: colors.text, fontSize: 14, fontWeight: '800', marginBottom: -spacing.sm },
  input: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 16,
  },
  captionInput: {
    minHeight: 72,
    lineHeight: 20,
  },
  consentRow: {
    minHeight: 44,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  consentText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '700',
  },
  submitButton: {
    minHeight: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '900',
  },
});
