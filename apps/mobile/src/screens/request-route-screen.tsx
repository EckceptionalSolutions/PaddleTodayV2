import { FormExitGuard } from '../components/form-exit-guard';
import { CharacterCount } from '../components/character-count';
import { submissionFailureMessage } from '../lib/submission-results';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type Ref } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCreateRiverRequestMutation } from '../api/queries';
import { AppButton } from '../components/app-button';
import { BoardHeader } from '../components/board-design';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { isValidEmailAddress } from '../lib/alerts';
import { androidBottomInset } from '../lib/safe-area';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

export default function RequestRouteScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ name?: string | string[] }>();
  const requestedName = (Array.isArray(params.name) ? params.name[0] : params.name)?.trim().slice(0, 240) ?? '';
  const prefillApplied = useRef(false);
  const insets = useSafeAreaInsets();
  const bottomContentInset = androidBottomInset(insets.bottom);
  const createRequestMutation = useCreateRiverRequestMutation();
  const submitting = useRef(false);
  const riverInput = useRef<TextInput>(null);
  const areaInput = useRef<TextInput>(null);
  const emailInput = useRef<TextInput>(null);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [riverName, setRiverName] = useState('');
  const [initialName, setInitialName] = useState('');
  const [area, setArea] = useState('');
  const [accessPoints, setAccessPoints] = useState('');
  const [notes, setNotes] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [status, setStatus] = useState('');
  const [received, setReceived] = useState('');
  function edit(setValue: (value: string) => void) {
    return (value: string) => {
      setReceived('');
      setValue(value);
    };
  }
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    if (!requestedName || prefillApplied.current) return;
    prefillApplied.current = true;
    if (!riverName) { setInitialName(requestedName); setRiverName(requestedName); }
  }, [requestedName, riverName]);

  const errors = validationAttempted ? {
    river: riverName.trim().length < 3 ? 'Add a river or route name with at least three characters.' : undefined,
    area: !area.trim() ? 'Add a state, city, or general area. A state abbreviation is enough.' : undefined,
    email: replyEmail.trim() && !isValidEmailAddress(replyEmail.trim()) ? 'Enter a valid email address or leave this field blank.' : undefined,
  } : {};

  async function submitRequest() {
    if (submitting.current) return;
    setValidationAttempted(true);
    setStatus('');
    const cleanRiverName = riverName.trim();
    const cleanArea = area.trim();
    const cleanAccessPoints = accessPoints.trim();
    const cleanNotes = notes.trim();

    if (cleanRiverName.length < 3) {
      riverInput.current?.focus();
      return;
    }
    if (!cleanArea) {
      areaInput.current?.focus();
      return;
    }

    const cleanReplyEmail = replyEmail.trim().toLowerCase();
    if (cleanReplyEmail && !isValidEmailAddress(cleanReplyEmail)) {
      emailInput.current?.focus();
      return;
    }

    submitting.current = true;
    try {
      await createRequestMutation.mutateAsync({
        routeName: cleanRiverName,
        state: cleanArea,
        putIn: cleanAccessPoints,
        takeOut: '',
        sources: '',
        notes: cleanNotes,
        replyEmail: cleanReplyEmail,
      });

      setReceived(cleanRiverName);
      scroll.current?.scrollTo({ y: 0, animated: false });
      setValidationAttempted(false);

      setInitialName('');
      setRiverName('');
      setArea('');
      setAccessPoints('');
      setNotes('');
      setReplyEmail('');
    } catch (error) {
      setStatus(submissionFailureMessage(error, 'Could not send this request. Your entries are still here; please try again.'));
    } finally {
      submitting.current = false;
    }
  }

  return (
    <>
      <FormExitGuard title="Leave route request?" busy={createRequestMutation.isPending}
        hasChanges={riverName !== initialName || [area, accessPoints, notes, replyEmail].some(value => Boolean(value.trim()))} />
      <KeyboardAvoidingView style={styles.keyboardWrap} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView ref={scroll} style={styles.screen} keyboardShouldPersistTaps="handled">
          <BoardHeader title="Request a route" subtitle="All we need is the river name and area." />
          <View style={styles.content}>
            {received ? <View style={styles.receipt} accessibilityLiveRegion="polite">
              <MaterialCommunityIcons name="check-circle-outline" size={26} color={colors.accent} accessible={false} />
              <View style={styles.receiptCopy}>
                <Text style={styles.fieldLabel}>Request received. Thanks for the lead.</Text>
                <Text style={styles.receiptName}>{received}</Text>
              </View>
            </View> : null}
            <View style={styles.form}>
              <Field maxLength={240} error={errors.river} label="River name *" value={riverName}
                onChangeText={edit(setRiverName)} placeholder="St. Croix River" inputRef={riverInput}
                editable={!createRequestMutation.isPending} />
              <Field
                label="City, state, or general area *"
                maxLength={64}
                error={errors.area}
                inputRef={areaInput}
                editable={!createRequestMutation.isPending}
                value={area}
                onChangeText={edit(setArea)}
                placeholder="Taylors Falls, MN"
              />
            </View>
            <View style={styles.form}>
              <Text accessibilityRole="header" style={styles.groupTitle}>Optional details</Text>
              <Field
                label="Access points"
                maxLength={240}
                editable={!createRequestMutation.isPending}
                value={accessPoints}
                onChangeText={edit(setAccessPoints)}
                placeholder="Launches, parks or bridges"
                multiline
              />
              <Field
                label="Notes"
                maxLength={4000}
                editable={!createRequestMutation.isPending}
                value={notes}
                onChangeText={edit(setNotes)}
                placeholder="Distance, hazards, shuttle tips or gauge links"
                multiline
              />
              <Field
                label="Your email"
                maxLength={240}
                error={errors.email}
                inputRef={emailInput}
                editable={!createRequestMutation.isPending}
                value={replyEmail}
                onChangeText={edit(setReplyEmail)}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
          </View>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: spacing.md + bottomContentInset }]}>
          {status ? <Text style={styles.statusText} accessibilityRole="alert">{status}</Text> : null}
          {received ? <AppButton label="Request another route" variant="secondary" style={styles.submitButton}
            onPress={() => { setReceived(''); riverInput.current?.focus(); }} />
            : <AppButton label="Send request" busyLabel="Sending…" busy={createRequestMutation.isPending}
              style={styles.submitButton} onPress={() => void submitRequest()} />}
        </View>
      </KeyboardAvoidingView>
    </>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType,
  autoCapitalize,
  inputRef,
  editable = true,
  error,
  maxLength,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'email-address';
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  inputRef?: Ref<TextInput>;
  editable?: boolean;
  error?: string;
  maxLength: number;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        ref={inputRef}
        editable={editable}
        maxLength={maxLength}
        style={[styles.input, multiline ? styles.textarea : null, error ? styles.inputError : null]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label.replace(' *', '')}
        accessibilityHint={[error, label.includes('*') ? 'Required field.' : '', `Up to ${maxLength} characters.`].filter(Boolean).join(' ')}
        aria-required={label.includes('*')}
        aria-invalid={Boolean(error)}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={keyboardType === 'email-address' ? false : undefined}
      />
      <CharacterCount value={value} limit={maxLength} />
      {error ? <Text style={styles.fieldError} accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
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
    padding: spacing.md,
    gap: spacing.md,
  },
  groupTitle: { color: colors.accentDeep, fontSize: 17, lineHeight: 23, fontWeight: '800' },
  form: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surfaceStrong },
  receipt: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.accentSoft },
  receiptCopy: { flex: 1, gap: spacing.xs },
  receiptName: { color: colors.accentDeep, fontSize: 15, lineHeight: 21 },
  footer: { backgroundColor: colors.surfaceStrong, borderTopColor: colors.border, borderTopWidth: 1, padding: spacing.md, gap: spacing.sm },
  field: {
    gap: 7,
  },
  fieldLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    color: colors.text,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  textarea: {
    minHeight: 76,
    lineHeight: 22,
  },
  inputError: { borderColor: colors.noGo },
  fieldError: { color: colors.noGo, fontSize: 13, lineHeight: 18 },
  submitButton: { minHeight: 48, width: '100%', maxWidth: 608, alignSelf: 'center' },
  statusText: {
    color: colors.noGo,
    fontSize: 14,
    lineHeight: 20,
  },
});
