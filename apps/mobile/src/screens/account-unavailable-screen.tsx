import { WebReady } from '../components/web-ready';
import { SectionCard } from '../components/section-card';
import { spacing, type AppColors } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';
import { ScrollView, StyleSheet, Text } from 'react-native';

export default function AccountUnavailableScreen() {
  const styles = useThemedStyles(createStyles);
  return <WebReady title="Account & backup">
    <ScrollView contentContainerStyle={styles.page}>
      <SectionCard title="On this device" subtitle="Your saved routes, notes and local drafts stay on this device.">
        <Text style={styles.body}>Account sign-in and backup are unavailable in this build. You can still plan trips and download routes for offline use.</Text>
      </SectionCard>
    </ScrollView>
  </WebReady>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  page: { padding: spacing.md },
  body: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
});
