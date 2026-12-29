import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radius, shadowForColors, spacing, typography, type AppColors } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';

export function SectionCard({
  title,
  subtitle,
  accessory,
  cover,
  spacious = false,
  flush = false,
  children,
}: PropsWithChildren<{
  title: string;
  subtitle?: string;
  accessory?: ReactNode;
  cover?: ReactNode;
  spacious?: boolean;
  flush?: boolean;
}>) {
  const styles = useThemedStyles(createStyles);
  const content = (
    <>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {accessory}
      </View>
      {children}
    </>
  );
  const padding = spacious ? styles.spacious : styles.standard;
  return (
    <View style={[flush ? styles.flush : styles.card, !cover && padding]}>
      {cover}
      {cover ? <View style={padding}>{content}</View> : content}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadowForColors(colors),
  },
  flush: { backgroundColor: colors.surfaceStrong, marginHorizontal: -spacing.md },
  standard: { padding: spacing.md, gap: spacing.sm },
  spacious: { padding: spacing.lg, gap: spacing.lg },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerCopy: {
    flex: 1,
    minWidth: 140,
    gap: 4,
  },
  title: {
    ...typography.section,
    color: colors.text,
  },
  subtitle: {
    ...typography.supporting,
    color: colors.textMuted,
  },
});
