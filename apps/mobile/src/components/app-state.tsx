import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { AppButton } from './app-button';
import { MotionReveal } from './motion-reveal';
import { useReducedMotion } from '../hooks/use-reduced-motion';

export function AppLoadingState({
  title,
  body,
}: {
  title: string;
  body?: string;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <ScrollView style={styles.stateScroll} contentContainerStyle={styles.centerState}>
      <ActivityIndicator size="large" color={colors.accent} />
      <Text accessibilityRole="header" style={styles.stateTitle}>{title}</Text>
      {body ? <Text style={styles.stateBody}>{body}</Text> : null}
    </ScrollView>
  );
}

export function AppErrorState({
  title,
  body,
  detail,
  actionLabel = 'Try again',
  icon = 'wifi-off',
  retrying = false,
  onRetry,
  secondaryAction,
}: {
  title: string;
  body: string;
  detail?: string;
  actionLabel?: string;
  icon?: 'wifi-off' | 'map-marker-question-outline';
  retrying?: boolean;
  onRetry?: () => void;
  secondaryAction?: { label: string; onPress: () => void };
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <ScrollView style={styles.stateScroll} contentContainerStyle={styles.centerState}>
      <View style={styles.iconShell}>
        <MaterialCommunityIcons name={icon} color={colors.noGo} size={24} />
      </View>
      <Text accessibilityRole="header" style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateBody}>{body}</Text>
      {detail ? (
        <Text style={styles.stateDetail} numberOfLines={4}>
          {detail}
        </Text>
      ) : null}
      {onRetry ? (
        <AppButton label={actionLabel} onPress={onRetry} busy={retrying} busyLabel="Retrying…" icon="refresh" style={{ marginTop: spacing.sm }} />
      ) : null}
      {secondaryAction ? (
        <AppButton variant="secondary" label={secondaryAction.label} onPress={secondaryAction.onPress} />
      ) : null}
    </ScrollView>
  );
}

export function AppRefreshNotice({
  label = 'Showing the last available update.',
  actionLabel = 'Retry refresh',
  compact = false,
  isError,
  isStale = false,
  generatedAt,
  dataUpdatedAt,
  retrying = false,
  onRetry,
}: {
  label?: string;
  actionLabel?: string;
  compact?: boolean;
  isError: boolean;
  isStale?: boolean;
  generatedAt?: string | null;
  dataUpdatedAt?: number;
  retrying?: boolean;
  onRetry: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const asOf = generatedAt && Date.parse(generatedAt);
  if (!isError && !isStale) {
    return null;
  }

  if (compact) {
    return <AppButton variant="secondary" icon="alert-circle-outline" style={styles.compactRefresh}
      label={isError ? 'Refresh failed · Retry' : 'Update needed · Refresh'}
      hint={asOf && asOf <= Date.now() ? `Snapshot from ${new Date(asOf).toLocaleString()}` : label}
      onPress={onRetry} busy={retrying} busyLabel="Refreshing conditions…" />;
  }

  return (
    <MotionReveal reducedMotion={reducedMotion} style={styles.refreshNotice} accessibilityRole="alert">
      <View style={styles.refreshNoticeCopy}>
        <Text style={styles.refreshNoticeTitle}>{isError ? 'Could not refresh' : 'Update needed'}</Text>
        <Text style={styles.refreshNoticeBody}>
          {label} {asOf && asOf <= Date.now() ? `Snapshot from ${new Date(asOf).toLocaleString()}.`
            : !isStale && dataUpdatedAt ? `Updated ${formatRelativeTime(dataUpdatedAt)}.` : ''}
        </Text>
      </View>
      <AppButton label={isError ? 'Retry' : 'Refresh'} accessibilityLabel={isError ? actionLabel : 'Refresh cached conditions'} onPress={onRetry} busy={retrying} busyLabel={isError ? 'Retrying…' : 'Refreshing…'} />
    </MotionReveal>
  );
}

function formatRelativeTime(timestamp: number) {
  const elapsedMinutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (elapsedMinutes < 1) return 'just now';
  if (elapsedMinutes === 1) return '1 minute ago';
  if (elapsedMinutes < 60) return `${elapsedMinutes} minutes ago`;
  const elapsedHours = Math.round(elapsedMinutes / 60);
  return elapsedHours === 1 ? '1 hour ago' : `${elapsedHours} hours ago`;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  stateScroll: { flex: 1, backgroundColor: colors.canvas },
  centerState: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  iconShell: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.noGoSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  stateTitle: {
    ...typography.title,
    color: colors.text,
    textAlign: 'center',
  },
  stateBody: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  stateDetail: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  compactRefresh: { backgroundColor: colors.fairSoft, borderColor: colors.warningBorder },
  refreshNotice: {
    borderRadius: radius.md,
    backgroundColor: colors.fairSoft,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    padding: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  refreshNoticeCopy: {
    flex: 1,
    minWidth: 140,
    gap: 2,
  },
  refreshNoticeTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
  },
  refreshNoticeBody: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
  },
});
