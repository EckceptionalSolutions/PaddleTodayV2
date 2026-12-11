import { useSyncExternalStore } from 'react';
import { markPhotoFailure, photoRecentlyFailed, subscribePhotoFailures } from '../lib/photo-failures';
import { illustrativePhotoForRiver, routePhotoForRiver, sizedPhotoUri, type RoutePhotoSize } from '../lib/route-photos';

export function useRoutePhoto(river: { slug: string; riverId?: string }, size: RoutePhotoSize = 'card', heroSrc?: string) {
  const primary = heroSrc ? { uri: sizedPhotoUri(heroSrc, size), isPlaceholder: false, sourceKind: 'river' } : routePhotoForRiver(river, size);
  const fallbackUri = primary.isPlaceholder ? primary.uri : illustrativePhotoForRiver(river, size);
  const failures = useSyncExternalStore(subscribePhotoFailures,
    () => Number(photoRecentlyFailed(primary.uri)) + 2 * Number(photoRecentlyFailed(fallbackUri)), () => 0);
  const useFallback = Boolean(failures & 1);
  const photo = useFallback ? { uri: fallbackUri, isPlaceholder: true, sourceKind: 'placeholder' } : primary;
  return {
    photo,
    unavailable: useFallback && Boolean(failures & 2),
    onError: () => markPhotoFailure(photo.uri),
  };
}
