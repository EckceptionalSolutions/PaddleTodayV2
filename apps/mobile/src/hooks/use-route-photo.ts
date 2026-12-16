import { useSyncExternalStore } from 'react';
import { markPhotoFailure, photoRecentlyFailed, subscribePhotoFailures } from '../lib/photo-failures';
import { illustrativePhotoForRiver, originalGalleryUri, routePhotoForRiver, sizedPhotoUri, type RoutePhotoSize } from '../lib/route-photos';

export function useRoutePhoto(river: { slug: string; riverId?: string }, size: RoutePhotoSize = 'card', heroSrc?: string) {
  const primary = heroSrc ? { uri: sizedPhotoUri(heroSrc, size), isPlaceholder: false, sourceKind: 'river' } : routePhotoForRiver(river, size);
  const fallbackUri = primary.isPlaceholder ? primary.uri : illustrativePhotoForRiver(river, size);
  const original = originalGalleryUri(primary.uri);
  // Pick a stable URL snapshot. Try the original only after the variant fails,
  // preserving its attribution until we actually need an illustrative photo.
  const uri = useSyncExternalStore(subscribePhotoFailures, () => {
    if (!photoRecentlyFailed(primary.uri)) return primary.uri;
    if (original !== primary.uri && !photoRecentlyFailed(original)) return original;
    return photoRecentlyFailed(fallbackUri) ? null : fallbackUri;
  }, () => primary.uri);
  const photo = uri === primary.uri ? primary
    : uri === original ? { ...primary, uri: original }
    : { uri: fallbackUri, isPlaceholder: true, sourceKind: 'placeholder' };
  return {
    photo,
    unavailable: uri === null,
    onError: () => markPhotoFailure(photo.uri),
  };
}
