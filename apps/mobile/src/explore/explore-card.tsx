import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { decisionColors } from '../components/rating-pill';
import { SaveToggleButton } from '../components/save-toggle-button';
import { useRoutePhoto } from '../hooks/use-route-photo';
import type { ExploreRiver } from '../lib/explore-map-model';
import { formatPaddleTimeRange, normalizeApiText } from '../lib/format';
import { routeDecisionPresentation } from '../lib/map-decision';
import { compactPaddleTime } from '../lib/route-facts';
import { stateAbbreviation } from '../lib/state-labels';
import { foregroundRipple, radius, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

export function ExploreCard({ river, saved, routeCount, segmentLabel, segmentEndpointLabel, onToggleSaved, onPress, onPressIn }: {
  river: ExploreRiver;
  saved: boolean;
  routeCount: number;
  segmentLabel?: string;
  segmentEndpointLabel?: string;
  onToggleSaved: () => void;
  onPress: () => void;
  onPressIn: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const { slug, name, reach, state, estimatedPaddleTime } = river.river;
  const { photo, unavailable, onError } = useRoutePhoto(river.river);
  const decision = routeDecisionPresentation(river);
  const tone = decisionColors(river.rating, decision.readiness, colors);
  const segment = river.selectedSegment;
  const hours = segment?.estimatedHours;
  const duration = compactPaddleTime(segment ? (hours ? formatPaddleTimeRange(hours.min, hours.max) : null) : estimatedPaddleTime);
  const drive = river.travelLabel?.replace(/ away$/, '');
  const call = decision.call === 'watch' ? 'Watch' : decision.label;
  const warning = river.liveData.overall !== 'live' ? normalizeApiText(river.liveData.summary) || 'Check source' : river.winter?.reason;
  const group = routeCount > 1 ? 'See all ' + routeCount + ' routes' : null;
  const hint = [decision.description, segmentLabel, segmentEndpointLabel, drive && 'Drive ' + drive, duration && 'Paddle ' + duration, warning].filter(Boolean).join('. ');

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={(group ?? 'Open route') + ': ' + name + ', ' + reach}
        accessibilityHint={hint} onPress={onPress} onPressIn={onPressIn} android_ripple={foregroundRipple}
        style={({ pressed }) => [styles.content, pressed && { opacity: 0.75 }]}>
        <View style={styles.row}>
          {!unavailable && !photo.isPlaceholder && width / fontScale >= 300 && (
            <Image key={photo.uri} source={{ uri: photo.uri }} onError={onError} resizeMode="cover" resizeMethod="resize"
              style={[styles.photo, width / fontScale < 360 && { width: 60 }]} />
          )}
          <View style={styles.copy}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.reach}>{[segmentEndpointLabel || reach, stateAbbreviation(state)].filter(Boolean).join(' · ')}</Text>
            {segmentLabel ? <Text style={styles.link}>{segmentLabel}</Text> : null}
            <View style={styles.facts}>
              <Text style={[styles.call, { backgroundColor: tone.backgroundColor, color: tone.textColor }]}>
                {call}{decision.score !== null ? ' · ' + decision.score : ''}
              </Text>
              {drive ? <View style={styles.fact}>
                <MaterialCommunityIcons name="car-outline" color={colors.accent} size={16} />
                <Text style={styles.meta}>{drive}</Text>
              </View> : null}
              {duration ? <View style={styles.fact}>
                <MaterialCommunityIcons name="waves" color={colors.accent} size={16} />
                <Text style={styles.meta}>{duration}</Text>
              </View> : null}
            </View>
            {group ? <Text style={styles.link}>{group} ›</Text> : null}
          </View>
        </View>
        {warning ? <Text style={styles.warning}>{warning}</Text> : null}
      </Pressable>
      <View style={styles.save}>
        <SaveToggleButton routeSlug={slug} routeLabel={name + ': ' + reach} compact borderless saved={saved} onPress={onToggleSaved} />
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surfaceStrong, overflow: 'hidden' },
  content: { padding: 10, gap: 8 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 86 },
  photo: { width: 78, alignSelf: 'stretch', minHeight: 86, maxHeight: 124, borderRadius: radius.md, backgroundColor: colors.canvasMuted },
  copy: { flex: 1, gap: 4 },
  save: { position: 'absolute', top: 3, right: 3 },
  name: { fontSize: 17, fontWeight: '900', color: colors.text, paddingRight: 42 },
  reach: { fontSize: 13, color: colors.textMuted, paddingRight: 38 },
  call: { fontSize: 12, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 3 },
  fact: { flexDirection: 'row', maxWidth: '100%', alignItems: 'center', gap: 3 },
  meta: { flexShrink: 1, fontSize: 12, color: colors.text, fontWeight: '600' },
  link: { fontSize: 13, fontWeight: '800', color: colors.accent },
  warning: { fontSize: 12, lineHeight: 17, color: colors.text, borderLeftWidth: 2, borderLeftColor: colors.warningBorder, paddingLeft: 6 },
});
