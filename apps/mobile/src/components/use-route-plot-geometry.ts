import { useMemo } from 'react';
import { boundsWithLocation, finiteSpanCoordinates, isFinitePoint, routeExtents } from './route-plot-map-model';
import type { RoutePlotMapProps } from './route-plot-map.types';

type GeometryProps = Pick<RoutePlotMapProps, 'points' | 'userLocation' | 'backgroundSpanCoordinates'
  | 'backgroundSpanSegments' | 'canonicalSpans' | 'refitOnPointChanges'>;

export function useRoutePlotGeometry({
  points, userLocation, backgroundSpanCoordinates, backgroundSpanSegments, canonicalSpans, refitOnPointChanges,
}: GeometryProps) {
  const visiblePoints = useMemo(() => points.filter(isFinitePoint), [points]);
  const backgroundSpans = useMemo(() => {
    const span = finiteSpanCoordinates(backgroundSpanCoordinates);
    return [
      ...(span.length >= 2 ? [span] : []),
      ...(backgroundSpanSegments ?? []).map(finiteSpanCoordinates).filter(segment => segment.length >= 2),
    ];
  }, [backgroundSpanCoordinates, backgroundSpanSegments]);
  const boundsSpans = refitOnPointChanges ? canonicalSpans : undefined;
  const extents = useMemo(() => routeExtents(visiblePoints, backgroundSpans, boundsSpans),
    [visiblePoints, backgroundSpans, boundsSpans]);
  const bounds = useMemo(() => boundsWithLocation(extents, userLocation), [extents, userLocation]);
  return { visiblePoints, backgroundSpans, bounds };
}
