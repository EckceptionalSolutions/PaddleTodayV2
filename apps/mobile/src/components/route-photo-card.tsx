import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { MotionPhotoBackground } from './motion-photo-background';
import { originalGalleryUri } from '../lib/route-photos';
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
  header?: boolean;
  onContributePhotos?: () => void;
}

export function RoutePhotoCard({
  river,
  height = 170,
  compact = false,
  header = false,
  onContributePhotos,
}: RoutePhotoCardProps) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // Preserve room for the first hazard labels below the raised tabs on short phones.
  const headerHeight = windowHeight < 600 ? 52 : 96;
  const narrowLayout = windowWidth < 360;
  const { photo, unavailable, onError } = useRoutePhoto(river, compact ? 'card' : 'hero');
  // A route header must depict the route or its river, even after an image failure.
  if (header && photo.isPlaceholder) return null;
  if (unavailable && !onContributePhotos) return null;
  const size = header ? { height: headerHeight, borderRadius: 0 } : unavailable ? { minHeight: height } : { height };
  const showCaption = !compact && !header;

  return (
    <MotionPhotoBackground
      uri={unavailable ? undefined : photo.uri}
      onError={onError}
      style={[styles.photo, size, compact ? styles.photoCompact : null, unavailable ? styles.photoFallback : null]}
      imageStyle={header ? headerCrop(photo.uri, windowWidth, headerHeight) : styles.photoImage}
    >
      {unavailable
        ? <RoutePhotoFallback compact={compact} label="Photo unavailable" />
        : <View style={showCaption ? styles.captionScrim : styles.scrim} />}
      {!unavailable && photo.sourceKind !== 'route' ? (
        <View style={[styles.placeholderBadge, compact && styles.placeholderBadgeCompact, header && styles.headerBadge]}>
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
      {!unavailable && showCaption ? (
        <View style={[styles.caption, narrowLayout ? styles.captionNarrow : null]}>
          <Text style={styles.captionKicker}>Route photos</Text>
          <Text style={styles.captionTitle} numberOfLines={narrowLayout ? 3 : 2}>
            {river.reach ?? river.name ?? 'Route photo'}
          </Text>
        </View>
      ) : null}
      {onContributePhotos ? <Pressable
        style={[styles.contributeButton, compact ? styles.contributeButtonCompact : null, unavailable ? styles.contributeButtonPlaceholder : null]}
        onPress={onContributePhotos}
        accessibilityRole="button"
        accessibilityLabel={`Add a photo of ${river.reach ?? river.name ?? 'this route'}`}
      >
        <MaterialCommunityIcons name="camera-plus" color={unavailable ? colors.accentDeep : colors.onImage} size={compact ? 17 : 18} />
        <Text style={[styles.contributeText, compact ? styles.contributeTextCompact : null, unavailable ? styles.contributeTextPlaceholder : null]}>
          Add a photo
        </Text>
      </Pressable> : null}
    </MotionPhotoBackground>
  );
}

// Vertical position within the available crop, equivalent to CSS object-position.
// Keep the paddler at the top of Pike River and the waterline in the Rice Creek portrait.
const headerCrops = [
  { path: '/river-groups/pike-river/pike-river-usgs-sampling.webp', width: 1598, height: 950, position: 0 },
  { path: '/rice-creek-peltier-to-long-lake/rice-creek-2.jpg', width: 1500, height: 2000, position: 0.66 },
];

function headerCrop(uri: string, width: number, headerHeight: number) {
  const src = originalGalleryUri(uri);
  const crop = headerCrops.find(image => src.endsWith(image.path));
  if (!crop) return undefined; // Center all other photos.
  const overflow = Math.max(0, width * crop.height / crop.width - headerHeight);
  return { top: -overflow * crop.position, bottom: -overflow * (1 - crop.position) };
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  photo: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.canvasMuted,
    justifyContent: 'space-between',
  },
  headerBadge: { left: 'auto', right: 10, minHeight: 24, paddingHorizontal: spacing.sm },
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
