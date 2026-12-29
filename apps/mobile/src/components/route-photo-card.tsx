import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { MotionPhotoBackground } from './motion-photo-background';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { RoutePhotoFallback } from './route-photo-fallback';

interface RoutePhotoCardProps {
  river: {
    slug: string;
    riverId?: string;
    name?: string;
    reach?: string;
  };
  height?: number;
  compact?: boolean;
  cover?: boolean;
  showCaption?: boolean;
  onContributePhotos?: () => void;
}

export function RoutePhotoCard({
  river,
  height = 170,
  compact = false,
  cover = false,
  showCaption = true,
  onContributePhotos,
}: RoutePhotoCardProps) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { width: windowWidth } = useWindowDimensions();
  const narrowLayout = windowWidth < 360;
  const { photo, unavailable, onError } = useRoutePhoto(river, compact ? 'card' : 'hero');
  const size = cover ? styles.cover : unavailable ? { minHeight: height } : { height };
  const showFallback = unavailable;
  if (unavailable && !onContributePhotos) return null;

  return (
    <MotionPhotoBackground
      uri={showFallback ? undefined : photo.uri}
      onError={onError}
      style={[styles.photo, size, compact ? styles.photoCompact : null, showFallback ? styles.photoFallback : null]}
      imageStyle={cover ? styles.coverCorners : styles.photoImage}
    >
      {showFallback ? <RoutePhotoFallback compact={compact} label={unavailable ? 'Photo unavailable' : 'No photo yet'} /> : <View style={showCaption && !compact ? styles.captionScrim : styles.scrim} />}
      {!showFallback && photo.sourceKind !== 'route' ? (
        <View style={[styles.placeholderBadge, compact ? styles.placeholderBadgeCompact : null]}>
          <MaterialCommunityIcons
            name="image"
            color={colors.onImage}
            size={compact ? 13 : 14}
          />
          <Text style={[styles.placeholderBadgeText, compact ? styles.placeholderBadgeTextCompact : null]}>
            {photo.isPlaceholder ? 'Illustrative photo' : 'River photo'}
          </Text>
        </View>
      ) : null}
      {!showFallback && !compact && showCaption ? (
        <View style={[styles.caption, narrowLayout ? styles.captionNarrow : null]}>
          <Text style={styles.captionKicker}>Route photos</Text>
          <Text style={styles.captionTitle} numberOfLines={narrowLayout ? 3 : 2}>
            {river.reach ?? river.name ?? 'Route photo'}
          </Text>
        </View>
      ) : null}
      {onContributePhotos ? <Pressable
        style={[styles.contributeButton, compact ? styles.contributeButtonCompact : null, showFallback ? styles.contributeButtonPlaceholder : null]}
        onPress={onContributePhotos}
        accessibilityRole="button"
        accessibilityLabel={`Add a photo of ${river.reach ?? river.name ?? 'this route'}`}
      >
        <MaterialCommunityIcons name="camera-plus" color={showFallback ? colors.accentDeep : colors.onImage} size={compact ? 17 : 18} />
        <Text style={[styles.contributeText, compact ? styles.contributeTextCompact : null, showFallback ? styles.contributeTextPlaceholder : null]}>
          Add a photo
        </Text>
      </Pressable> : null}
    </MotionPhotoBackground>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  photo: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.canvasMuted,
    justifyContent: 'space-between',
  },
  cover: {
    width: '100%',
    aspectRatio: 16 / 9,
    maxHeight: 320,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  coverCorners: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  photoCompact: {
    borderRadius: radius.md,
  },
  photoFallback: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  photoImage: {
    borderRadius: radius.lg,
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 24, 29, 0.18)',
  },
  captionScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.photoScrim },
  caption: {
    padding: spacing.md,
    paddingRight: 126,
  },
  captionNarrow: {
    paddingRight: spacing.md,
  },
  captionKicker: {
    color: colors.onImage,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  captionTitle: {
    color: colors.onImage,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '900',
    textShadowColor: 'rgba(0, 0, 0, 0.28)',
    textShadowRadius: 5,
  },
  placeholderBadge: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.sm,
    minHeight: 32,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(10, 24, 29, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.48)',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  placeholderBadgeCompact: {
    minHeight: 28,
    paddingHorizontal: 9,
  },
  placeholderBadgeText: {
    color: colors.onImage,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  placeholderBadgeTextCompact: {
    fontSize: 10,
  },
  contributeButton: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(10, 24, 29, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.48)',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contributeButtonCompact: {
    minHeight: 44,
    paddingHorizontal: 10,
  },
  contributeText: {
    flexShrink: 1,
    color: colors.onImage,
    fontSize: 12,
    fontWeight: '900',
  },
  contributeTextCompact: {
    fontSize: 11,
  },
  contributeButtonPlaceholder: { position: 'relative', right: 0, bottom: 0, marginRight: spacing.sm, marginVertical: spacing.sm, maxWidth: '55%', backgroundColor: colors.surfaceStrong, borderColor: colors.border },
  contributeTextPlaceholder: { color: colors.accentDeep, fontWeight: '600' },
});
