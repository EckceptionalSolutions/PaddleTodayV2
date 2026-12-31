import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../components/app-button';
import { BoardHeader, boardTint } from '../components/board-design';
import { WebReady } from '../components/web-ready';
import { resolveWebUrl } from '../lib/api-base-url';
import { openExternalUrl } from '../lib/external-links';
import { androidBottomInset } from '../lib/safe-area';
import { useThemedStyles } from '../theme/theme-provider';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';

export default function AccountUnavailableScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const web = Platform.OS === 'web';
  return <WebReady title="Account & backup">
    <ScrollView style={styles.root} contentContainerStyle={{ paddingBottom: androidBottomInset(insets.bottom) + spacing.xl }}>
      <BoardHeader title={web ? 'Sign in on the web' : 'On this device'}
        subtitle={web ? 'Manage your account on the PaddleToday website.' : 'Account backup is unavailable in this build.'}
        actions={<MaterialCommunityIcons name={web ? 'web' : 'cellphone'} color={boardTint} size={30} accessible={false} />} />
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>{web ? 'My trips' : 'Saved routes & plans'}</Text>
        <Text style={styles.body}>{web
          ? 'Sign in to plan your next paddle and see your paddling log.'
          : 'Your saved routes, notes and drafts stay on this device. You can still plan trips and download routes for offline use.'}</Text>
        {web ? <AppButton label="Open My trips" icon="open-in-new" onPress={() => { void openExternalUrl(resolveWebUrl('/trips/')); }} />
          : <AppButton label="Open Saved" icon="bookmark-outline" onPress={() => router.push('/saved')} />}
      </View>
    </ScrollView>
  </WebReady>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  card: { gap: spacing.md, margin: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surfaceStrong },
  title: { ...typography.section, color: colors.text },
  body: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
});
