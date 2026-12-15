import type { PaddleTrack } from '@paddletoday/api-contract';
import { memo, useMemo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { projectTrackOutline } from '../lib/offline-route-outline';
import { StyleSheet, Text, View } from 'react-native';
import { decodePaddleTrackPolylines } from '../lib/paddle-tracking';
import { radius, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

export const PaddleTrackDiagram = memo(function PaddleTrackDiagram({ track, height = 220 }: { track: PaddleTrack; height?: number }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const plotHeight = height - 24;
  const outline = useMemo(
    () => projectTrackOutline(decodePaddleTrackPolylines(track), 300, plotHeight),
    [track, plotHeight],
  );
  if (!outline) return null;
  const [start, finish] = outline.markers;
  return <View style={[styles.frame, { height }]} accessible accessibilityRole="image" accessibilityLabel="Recorded paddle route map">
    <Text style={styles.label}>Paddle route</Text>
    <Svg width="100%" height={plotHeight} viewBox={`0 0 300 ${plotHeight}`} pointerEvents="none">
      <Path d={outline.path} fill="none" stroke={colors.accentDeep} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={start.x} cy={start.y} r={7} fill="#26845E" stroke={colors.surfaceStrong} strokeWidth={2} />
      <Circle cx={finish.x} cy={finish.y} r={5} fill="#C45442" stroke={colors.surfaceStrong} strokeWidth={2} />
    </Svg>
  </View>;
});

const createStyles = (colors: AppColors) => StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: radius.md, backgroundColor: colors.canvasMuted, paddingTop: 24 },
  label: { position: 'absolute', top: 10, left: 14, color: colors.textMuted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
});
