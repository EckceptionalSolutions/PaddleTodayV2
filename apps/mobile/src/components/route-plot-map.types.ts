import type { EdgePadding } from 'react-native-maps';
import type { MapViewport } from '../lib/map-viewport';
import type { RoutePlotPoint, RouteSpanCoordinate } from './route-plot-map-model';

export interface RoutePlotMapHandle {
  focusSelected: () => void;
  focusAll: () => void;
  focusUserArea: () => void;
  locate?: () => void;
}

export interface RoutePlotMapProps {
  points: RoutePlotPoint[];
  onReady?: () => void;
  onPanDrag?: () => void;
  onNativeReady?: () => void;
  onTilesLoaded?: () => void;
  initialViewport?: MapViewport;
  onViewportChange?: (viewport: MapViewport) => void;
  selectedId?: string | null;
  userLocation?: { latitude: number; longitude: number; label?: string | null } | null;
  backgroundSpanCoordinates?: RouteSpanCoordinate[] | null;
  backgroundSpanSegments?: RouteSpanCoordinate[][];
  canonicalSpans?: ReadonlyMap<string, RouteSpanCoordinate[]>;
  onSelectPoint?: (point: RoutePlotPoint) => void;
  onViewSelected?: (point: RoutePlotPoint) => void;
  onZoomLevelChange?: (zoomLevel: number) => void;
  height?: number;
  showFooter?: boolean;
  showAllControl?: boolean;
  interactive?: boolean;
  fullBleed?: boolean;
  markerMode?: 'score' | 'pin';
  fitToAllOnReady?: boolean;
  fitToAllEdgePadding?: number | EdgePadding;
  fitToSelectedOnReady?: boolean;
  focusOnSelect?: boolean;
  selectedFocusBottomInset?: number;
  exploreTopInset?: number;
  refitOnPointChanges?: boolean;
  clusterMarkers?: boolean;
  declutterScores?: boolean;
  dimUnselectedMarkers?: boolean;
}
