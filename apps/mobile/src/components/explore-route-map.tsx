import { useIsFocused } from '@react-navigation/native';
import { memo, useCallback, useEffect, useRef, useState, type ComponentProps, type RefObject } from 'react';
import { exploreCameraAction, restoreExploreViewport, type ExploreCameraState, type ExploreViewportSnapshot } from '../lib/explore-camera';
import type { MapViewport } from '../lib/map-viewport';
import { RoutePlotMap, type RoutePlotMapHandle } from './route-plot-map';

type ExploreRouteMapProps = ComponentProps<typeof RoutePlotMap> & {
  mapRef: RefObject<RoutePlotMapHandle | null>;
  viewportMemory: RefObject<ExploreViewportSnapshot | null>;
  cameraContext: string;
  selectedSlug: string | null;
  hasFilters: boolean;
  locateRequest: number;
  onLocated: () => void;
};

// This component lives exactly as long as the map, while its viewport memory
// belongs to Explore and survives List or an empty-result view.
export const ExploreRouteMap = memo(function ExploreRouteMap({ mapRef, viewportMemory, cameraContext, selectedSlug, hasFilters, locateRequest, onLocated, ...mapProps }: ExploreRouteMapProps) {
  const isFocused = useIsFocused();
  const [ready, setReady] = useState(false);
  const [initialViewport] = useState(() => restoreExploreViewport(viewportMemory.current, cameraContext));
  const cameraState = useRef<ExploreCameraState | null>(initialViewport ? { context: cameraContext, selectedSlug } : null);
  const onReady = useCallback(() => {
    // MapKit invokes onMapReady from its render callback. Defer the state
    // update so Fabric does not reconcile marker children re-entrantly while
    // react-native-maps is still finishing that native callback.
    requestAnimationFrame(() => setReady(true));
  }, []);
  const rememberViewport = useCallback((viewport: MapViewport) => {
    const copy = restoreExploreViewport({ context: cameraContext, viewport }, cameraContext);
    if (copy) viewportMemory.current = { context: cameraContext, viewport: copy };
  }, [cameraContext, viewportMemory]);
  const hasLocation = Boolean(mapProps.userLocation);
  const hasOutline = Boolean(mapProps.selectedId && mapProps.canonicalSpans?.has(mapProps.selectedId));
  const pendingOutline = useRef<string | null>(null);
  const onPanDrag = useCallback(() => { pendingOutline.current = null; }, []);

  useEffect(() => {
    if (!isFocused || !ready) return;
    const frame = requestAnimationFrame(() => {
      const next = { context: cameraContext, selectedSlug };
      const changedSelection = selectedSlug && cameraState.current?.selectedSlug !== selectedSlug;
      const action = exploreCameraAction(cameraState.current, next, hasFilters, hasLocation);
      cameraState.current = next;
      if (!selectedSlug || locateRequest) pendingOutline.current = null;
      if (locateRequest && hasLocation) {
        mapRef.current?.locate?.();
        onLocated();
      } else if (changedSelection || (hasOutline && selectedSlug && pendingOutline.current === selectedSlug)) {
        // Frame the access points immediately and include bends once the
        // outline arrives. Never undo a pan, a dismissal or a restored view.
        pendingOutline.current = hasOutline ? null : selectedSlug;
        mapRef.current?.focusSelected();
      } else if (action === 'all') mapRef.current?.focusAll();
      else if (action === 'user') mapRef.current?.focusUserArea();
    });
    return () => cancelAnimationFrame(frame);
  }, [cameraContext, hasOutline, hasFilters, hasLocation, isFocused, mapRef, ready, selectedSlug, locateRequest, onLocated, mapProps.exploreTopInset, mapProps.selectedFocusBottomInset]);

  return <RoutePlotMap {...mapProps} ref={mapRef} onPanDrag={onPanDrag} initialViewport={initialViewport} onViewportChange={rememberViewport} onReady={onReady} />;
});
