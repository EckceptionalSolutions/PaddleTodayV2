import { StyleSheet, View } from 'react-native';
import { projectPointNumber, type MapBounds, type RouteSpanCoordinate } from './route-plot-map-model';

export function ProjectedRouteSpan({
  coordinates,
  bounds,
  tone,
}: {
  coordinates: RouteSpanCoordinate[];
  bounds: MapBounds;
  tone: 'background' | 'selected';
}) {
  const projected = coordinates.map((point) => projectPointNumber(point.latitude, point.longitude, bounds));
  const left = Math.min(...projected.map((point) => point.left));
  const right = Math.max(...projected.map((point) => point.left));
  const top = Math.min(...projected.map((point) => point.top));
  const bottom = Math.max(...projected.map((point) => point.top));

  return (
    <View
      pointerEvents="none"
      style={[
        styles.span,
        styles[tone],
        {
          left: `${left}%`,
          top: `${top}%`,
          width: `${Math.max(right - left, 3)}%`,
          height: `${Math.max(bottom - top, 3)}%`,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  span: {
    position: 'absolute',
    minWidth: 26,
    minHeight: 26,
    borderRadius: 999,
    borderWidth: 3,
  },
  background: {
    borderColor: 'rgba(37, 99, 235, 0.24)',
    backgroundColor: 'rgba(37, 99, 235, 0.06)',
  },
  selected: {
    borderColor: 'rgba(37, 99, 235, 0.42)',
    backgroundColor: 'rgba(37, 99, 235, 0.1)',
  },
});
