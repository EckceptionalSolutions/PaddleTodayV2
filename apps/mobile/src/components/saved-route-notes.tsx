import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { AppButton } from './app-button';
import { type SavedRiverRecord, useSavedRivers } from '../providers/saved-rivers-provider';
import { type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

export function SavedNoteAction({ river, onEdit }: { river: SavedRiverRecord; onEdit: (river: SavedRiverRecord) => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return <Pressable accessibilityRole="button"
    accessibilityLabel={`${river.notes ? 'Edit' : 'Add'} personal note: ${river.name}${river.reach ? `, ${river.reach}` : ''}`}
    style={styles.noteAction} onPress={event => { event.stopPropagation(); onEdit(river); }}>
    <MaterialCommunityIcons name={river.notes ? 'note-edit-outline' : 'note-plus-outline'} size={21} color={colors.accentDeep} />
  </Pressable>;
}

export function SavedRouteNotes({ river }: { river: SavedRiverRecord }) {
  const styles = useThemedStyles(createStyles);
  const [expanded, setExpanded] = useState(false);
  const note = river.notes;
  if (!note) return null;
  const preview = Array.from(note).slice(0, 180).join('').split('\n').slice(0, 3).join('\n').trimEnd();
  const truncated = preview.length < note.trimEnd().length;
  const routeLabel = `${river.name}${river.reach ? `, ${river.reach}` : ''}`;
  return <View style={styles.preview}>
    <Text style={styles.note}>{expanded || !truncated ? note : `${preview}…`}</Text>
    {truncated ? <Pressable accessibilityRole="button" accessibilityLabel={`${expanded ? 'Show less' : 'Show full'} personal note: ${routeLabel}`}
      accessibilityState={{ expanded }} aria-expanded={expanded} style={styles.button} onPress={() => setExpanded(current => !current)}>
      <Text style={styles.buttonText}>{expanded ? 'Show less' : 'Show full note'}</Text>
    </Pressable> : null}
  </View>;
}

export function SavedRouteNotesEditor({ river, onClose }: { river: SavedRiverRecord; onClose: () => void }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { updateSavedRiverNotes } = useSavedRivers();
  const [draft, setDraft] = useState(river.notes || '');
  const [saving, setSaving] = useState(false);
  const savingInFlight = useRef(false);
  const [error, setError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  function requestClose() {
    if (savingInFlight.current) return;
    if (draft.trim() !== (river.notes || '').trim()) setConfirmDiscard(true);
    else onClose();
  }
  async function save() {
    if (savingInFlight.current) return;
    savingInFlight.current = true;
    setSaving(true);
    setError('');
    try {
      const saved = await updateSavedRiverNotes(river.slug, draft);
      if (saved) onClose();
      else setError('Could not save your note. Your draft is still here. Please try again.');
    } catch {
      setError('Could not save your note. Your draft is still here. Please try again.');
    } finally {
      savingInFlight.current = false;
      setSaving(false);
    }
  }
  return (
      <Modal visible animationType={reducedMotion ? 'none' : 'slide'} presentationStyle="pageSheet" onRequestClose={requestClose}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.editor, { paddingTop: Math.max(24, insets.top), paddingBottom: Math.max(24, insets.bottom) }]}>
            <Text accessibilityRole="header" style={styles.title}>Notes for {river.name}</Text>
            <Text style={styles.help}>{river.reach}</Text>
            {confirmDiscard ? <View style={styles.confirmation}>
              <Text accessibilityRole="header" style={styles.label}>Discard your unsaved changes?</Text>
              <Text style={styles.help}>Your previously saved note will stay as it was.</Text>
              <AppButton label="Keep editing" onPress={() => setConfirmDiscard(false)} />
              <AppButton label="Discard changes" variant="secondary" onPress={onClose} />
            </View> : <>
            <Text style={styles.help}>Only stored on this device. Add parking, shuttle, or launch reminders.</Text>
            <Text style={styles.label}>Your note</Text>
            <TextInput accessibilityLabel="Your note" style={styles.input} value={draft} onChangeText={setDraft} multiline maxLength={2000} autoFocus editable={!saving} textAlignVertical="top" placeholder="Parking, shuttle arrangements, preferred launch…" placeholderTextColor={colors.textMuted} />
            <Text style={styles.help}>{draft.length}/2,000 characters. Clear the note and save to remove it.</Text>
            {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
            <View style={styles.actions}>
              <AppButton label="Cancel" variant="secondary" disabled={saving} onPress={requestClose} />
              <AppButton label="Save note" busy={saving} busyLabel="Saving…" onPress={() => void save()} />
            </View>
            </>}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  noteAction: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  preview: { paddingHorizontal: 10, paddingVertical: 4, borderLeftWidth: 3, borderColor: colors.accentBorder },
  note: { color: colors.text, fontSize: 14, lineHeight: 21 },
  button: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', alignSelf: 'flex-start' },
  buttonText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  editor: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 24, gap: 16 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  label: { color: colors.text, fontWeight: '600' },
  help: { color: colors.textMuted, fontSize: 14, lineHeight: 21 },
  input: { minHeight: 160, padding: 12, borderWidth: 1, borderColor: colors.textMuted, borderRadius: 10, color: colors.text, fontSize: 16 },
  error: { color: colors.noGo, fontSize: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 12 },
  confirmation: { gap: 16 },
});
