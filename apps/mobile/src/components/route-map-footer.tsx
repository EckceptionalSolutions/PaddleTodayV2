import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { legendItemsForPoints, type RoutePlotPoint } from './route-plot-map-model';

export function RouteMapFooter({
  points,
  selectedPoint,
  onViewSelected,
}: {
  points: RoutePlotPoint[];
  selectedPoint: RoutePlotPoint | null;
  onViewSelected?: (point: RoutePlotPoint) => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const legendItems = legendItemsForPoints(points, colors);

  const legend = (
    <View style={onViewSelected ? styles.hubLegend : styles.legend}>
      {legendItems.map(item => <LegendDot key={item.label} color={item.color} label={item.label} />)}
    </View>
  );

  return (
    <View>
      {onViewSelected ? legend : null}
      <View style={styles.footer}>
        <View style={styles.footerCopy}>
          {onViewSelected ? null : <Text style={styles.footerLabel}>Map view</Text>}
          <Text style={styles.footerTitle} numberOfLines={onViewSelected ? undefined : 1}>
            {selectedPoint?.label ?? 'No routes to show'}
          </Text>
          {selectedPoint?.meta ? (
            <Text style={styles.footerMeta} numberOfLines={onViewSelected ? undefined : 1}>
              {selectedPoint.meta}
            </Text>
          ) : null}
        </View>
        <View style={styles.footerActions}>
          {onViewSelected ? null : legend}
          {selectedPoint && onViewSelected ? (
            <Pressable
              style={styles.viewCardButton}
              onPress={() => onViewSelected(selectedPoint)}
              accessibilityRole="button"
              accessibilityLabel={`View card for ${selectedPoint.label}`}
            >
              <Text style={styles.viewCardButtonText}>View card</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  footerCopy: {
    flex: 1,
    gap: 2,
  },
  footerLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  footerTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  footerMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  footerActions: {
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  legend: {
    gap: spacing.xs,
  },
  hubLegend: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.md, rowGap: spacing.xs,
    padding: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  viewCardButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  viewCardButtonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '900',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
});
