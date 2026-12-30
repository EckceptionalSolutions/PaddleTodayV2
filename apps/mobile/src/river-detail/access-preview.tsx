import { launchPin, finishPin } from './landing-colors';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import type { RoutePlotPoint, RouteSpanCoordinate } from '../components/route-plot-map';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { projectAccessPreview } from './project-access-preview';

export function AccessPreview({ points, span, onRetry }: {
  points: RoutePlotPoint[];
  span?: RouteSpanCoordinate[];
  onRetry?: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const outline = useMemo(() => projectAccessPreview(points, span), [points, span]);
  const legend = outline?.path ? 'A  Put-in     B  Take-out' : 'A  Put-in     B  Take-out  ·  Points only';
  return (
    <View style={styles.frame}>
      {outline ? <>
        <View style={styles.heading}>
          <Text style={styles.legend}>{legend}</Text>
          <Text style={styles.legend}>N ↑</Text>
        </View>
        <Svg width="100%" height={126} viewBox="0 0 300 138" pointerEvents="none">
          {outline.path ? <Path d={outline.path} fill="none" stroke={colors.accent}
            strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /> : null}
          {outline.markers.map(({ id, x, y }, index) => (
            <G key={id}>
              <Circle cx={x} cy={y} r={12} strokeWidth={2} stroke={colors.surfaceStrong}
                fill={(index === 0 ? launchPin : finishPin).backgroundColor} />
              <SvgText x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight="bold"
                fill={(index === 0 ? launchPin : finishPin).color}>{index === 0 ? 'A' : 'B'}</SvgText>
            </G>
          ))}
        </Svg>
      </> : null}
      {onRetry ? (
        <Pressable accessibilityRole="button" android_ripple={foregroundRipple} onPress={onRetry}>
          <Text style={styles.action}>Retry interactive map</Text>
        </Pressable>
      ) : <Text style={styles.action}>Loading map…</Text>}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  frame: { flex: 1, justifyContent: 'center', backgroundColor: colors.accentSoft, borderRadius: radius.md, overflow: 'hidden' },
  heading: { paddingTop: spacing.sm, paddingHorizontal: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
  legend: { flexShrink: 1, color: colors.accentDeep, fontSize: 12, fontWeight: '700' },
  action: { minHeight: 48, color: colors.accentDeep, fontWeight: '800', textAlign: 'center', paddingVertical: spacing.md },
});
