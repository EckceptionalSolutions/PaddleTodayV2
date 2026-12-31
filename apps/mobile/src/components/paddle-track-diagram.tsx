import type { PaddleTrack } from '@paddletoday/api-contract';
import { memo, useMemo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { projectTrackOutline } from '../lib/offline-route-outline';
import { StyleSheet, Text, View } from 'react-native';
import { decodePaddleTrackPolylines } from '../lib/paddle-tracking';
import { radius, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

export const PaddleTrackDiagram = memo(function PaddleTrackDiagram({ track, height = 220, thumbnail = false }: { track: PaddleTrack; height?: number; thumbnail?: boolean }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const plotHeight = thumbnail ? 160 : height - 24;
  const plotWidth = thumbnail ? 160 : 300;
  const outline = useMemo(
    () => projectTrackOutline(decodePaddleTrackPolylines(track), plotWidth, plotHeight, thumbnail),
    [track, plotWidth, plotHeight, thumbnail],
  );
  if (!outline) return null;
  const [start, finish] = outline.markers;
  const loop = thumbnail && Math.hypot(start.x - finish.x, start.y - finish.y) < 22;
  return <View style={[styles.frame, thumbnail && styles.thumb, { height }]} accessible accessibilityRole="image" accessibilityLabel="Recorded paddle route map">
    {!thumbnail && <Text style={styles.label}>Paddle route</Text>}
    <Svg width="100%" height={thumbnail ? height : plotHeight} viewBox={`0 0 ${plotWidth} ${plotHeight}`} pointerEvents="none">
      {thumbnail && <>
        <Path d="M-8 52 Q32 15 80 37 T168 22 V-4 H-8 Z M-8 120 Q36 140 80 119 T168 109 V164 H-8 Z" fill={colors.mapWater} opacity={0.55} />
        <Path d={outline.path} fill="none" stroke={colors.surfaceStrong} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
      </>}
      <Path d={outline.path} fill="none" stroke={colors.accentDeep} strokeWidth={thumbnail ? 8 : 4} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={start.x} cy={start.y} r={thumbnail ? (loop ? 17 : 13) : 7} fill="#26845E" stroke={colors.surfaceStrong} strokeWidth={thumbnail ? 4 : 2} />
      <Circle cx={finish.x} cy={finish.y} r={thumbnail ? (loop ? 8 : 12) : 5} fill="#C45442" stroke={colors.surfaceStrong} strokeWidth={thumbnail ? 4 : 2} />
    </Svg>
  </View>;
});

const createStyles = (colors: AppColors) => StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: radius.md, backgroundColor: colors.canvasMuted, paddingTop: 24 },
  thumb: { width: '100%', paddingTop: 0, backgroundColor: colors.surface },
  label: { position: 'absolute', top: 10, left: 14, color: colors.textMuted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
});
