import photos from './reviewed-route-photos.json' with { type: 'json' };
import type { RouteGalleryPhoto } from './route-gallery-types';
import type { River } from '../lib/types';

// One photograph can show a shared access for several trips and a different
// stretch for others. Never infer a match from a river name or state.
export const reviewedRoutes = new Map<string, RouteGalleryPhoto>();
export const reviewedRiverFallbacks = new Map<string, RouteGalleryPhoto>();

for (const record of photos) {
  const { src, caption, credit, sourceUrl, sourceTitle, licenseUrl, licenseLabel } = record;
  const photo: RouteGalleryPhoto = {
    id: 'reviewed-' + src.slice(src.lastIndexOf('/') + 1, src.lastIndexOf('.')),
    src,
    caption,
    alt: record.alt ?? caption,
    credit,
    takenLabel: licenseLabel,
    attribution: { sourceUrl, sourceTitle, licenseUrl },
  };
  for (const slug of record.routes) reviewedRoutes.set(slug, photo);
  for (const slug of record.riverFallbacks) reviewedRiverFallbacks.set(slug, photo);
}

// Some original route records describe a specific proxy image. Keep the
// existing evidence labels, but show the actual selection and its source.
const imageLabels = new Set(['Photo context', 'Image decision', 'Approved imagery decision', 'Approved route image', 'Route image']);

export function applyPhotoReview(route: River): River {
  const exact = reviewedRoutes.get(route.slug);
  const photo = exact ?? reviewedRiverFallbacks.get(route.slug);
  if (!photo || !route.evidenceNotes.some(item => imageLabels.has(item.label))) return route;
  return {
    ...route,
    evidenceNotes: route.evidenceNotes.map(item => imageLabels.has(item.label) ? {
      label: item.label,
      value: photo.caption,
      note: exact
        ? 'This photo shows part of the route or an access point. Conditions may have changed.'
        : 'This photo shows the same river and may be from a different stretch.',
      sourceUrl: photo.attribution?.sourceUrl,
    } : item),
  };
}
