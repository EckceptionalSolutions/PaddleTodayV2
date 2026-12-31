import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { boardInk } from '../components/board-design';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { radius, spacing, type AppColors } from '../theme/tokens';

export function LibraryTools({ onSearch, searchOpen, onOffline, onLog, inHeader, syncLabel }: {
  onSearch?: () => void;
  searchOpen: boolean;
  onOffline: () => void;
  onLog?: () => void;
  inHeader: boolean;
  syncLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const ink = inHeader ? boardInk : colors.accentDeep;
  function choose(action: () => void) {
    setOpen(false);
    action();
  }
  return <View style={styles.tools}>
    {onSearch && <Pressable accessibilityRole="button" accessibilityLabel={searchOpen ? 'Close search' : 'Search trips and routes'}
      accessibilityState={{ expanded: searchOpen }} onPress={onSearch} style={styles.icon}>
      <MaterialCommunityIcons name={searchOpen ? 'close' : 'magnify'} size={24} color={ink} />
    </Pressable>}
    <Pressable accessibilityRole="button" accessibilityLabel="More trip options" accessibilityState={{ expanded: open }}
      onPress={() => setOpen(true)} style={styles.icon}>
      <MaterialCommunityIcons name="dots-horizontal" size={25} color={ink} />
    </Pressable>
    <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={[styles.layer, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <ScrollView style={styles.sheet} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>Trip options</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close trip options" style={styles.icon} onPress={() => setOpen(false)}>
              <MaterialCommunityIcons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Offline downloads & local drafts" onPress={() => choose(onOffline)} style={styles.action}>
            <MaterialCommunityIcons name="download-box-outline" color={colors.accent} size={22} />
            <Text style={styles.label}>Offline downloads &amp; local drafts</Text>
            <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={20} />
          </Pressable>
          {onLog && <Pressable accessibilityRole="button" accessibilityLabel="Log a past paddle" onPress={() => choose(onLog)} style={styles.action}>
            <MaterialCommunityIcons name="notebook-plus-outline" color={colors.accent} size={22} />
            <Text style={styles.label}>Log a past paddle</Text>
            <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={20} />
          </Pressable>}
          {syncLabel && <Text style={styles.sync}>{syncLabel}</Text>}
        </ScrollView>
      </View>
    </Modal>
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  tools: { flexDirection: 'row', justifyContent: 'flex-end' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  layer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.38)', justifyContent: 'flex-end', paddingHorizontal: 12 },
  sheet: { flexGrow: 0, borderRadius: radius.lg, backgroundColor: colors.surfaceStrong, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { padding: spacing.md },
  heading: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, fontSize: 20, color: colors.text, fontWeight: '800' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, borderTopColor: colors.border, borderTopWidth: 1 },
  label: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
  sync: { color: colors.textMuted, fontSize: 13, paddingVertical: 6 },
});
