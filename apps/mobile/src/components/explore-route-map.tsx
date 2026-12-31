import { useIsFocused } from '@react-navigation/native';
import { memo, useCallback, useEffect, useRef, useState, type ComponentProps, type RefObject } from 'react';
import { exploreCameraAction, needsPreviewFit, restoreExploreViewport, type ExplorePreviewFrame, type ExploreCameraState, type ExploreViewportSnapshot } from '../lib/explore-camera';
import type { MapViewport } from '../lib/map-viewport';
import { RoutePlotMap, type RoutePlotMapHandle } from './route-plot-map';

type ExploreRouteMapProps = ComponentProps<typeof RoutePlotMap> & {
  mapRef: RefObject<RoutePlotMapHandle | null>;
  viewportMemory: RefObject<ExploreViewportSnapshot | null>;
  cameraContext: string;
  selectedSlug: string | null;
  previewOpen: boolean;
  hasFilters: boolean;
  locateRequest: number;
  onLocated: () => void;
};

// This component lives exactly as long as the map, while its viewport memory
// belongs to Explore and survives List or an empty-result view.
export const ExploreRouteMap = memo(function ExploreRouteMap({ mapRef, viewportMemory, cameraContext, selectedSlug, previewOpen, hasFilters, locateRequest, onLocated, ...mapProps }: ExploreRouteMapProps) {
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
  const activeFit = useRef<ExplorePreviewFrame | null>(null);
  const onPanDrag = useCallback(() => { activeFit.current = null; }, []);

  useEffect(() => {
    if (!isFocused || !previewOpen) activeFit.current = null;
    if (!isFocused || !ready) return;
    const frame = requestAnimationFrame(() => {
      const next = { context: cameraContext, selectedSlug };
      const changedSelection = cameraState.current?.selectedSlug !== selectedSlug;
      const preview = selectedSlug && previewOpen ? {
        slug: selectedSlug, hasOutline, top: mapProps.exploreTopInset ?? 0, bottom: mapProps.selectedFocusBottomInset ?? 0,
      } : null;
      const action = exploreCameraAction(cameraState.current, next, hasFilters, hasLocation);
      cameraState.current = next;
      if (!selectedSlug || locateRequest) activeFit.current = null;
      if (locateRequest && hasLocation) {
        mapRef.current?.locate?.();
        onLocated();
      } else if (preview && needsPreviewFit(activeFit.current, preview, changedSelection)) {
        activeFit.current = preview;
        mapRef.current?.focusSelected();
      } else if (action === 'all') mapRef.current?.focusAll();
      else if (action === 'user') mapRef.current?.focusUserArea();
    });
    return () => cancelAnimationFrame(frame);
  }, [cameraContext, hasOutline, hasFilters, hasLocation, isFocused, mapRef, ready, selectedSlug, previewOpen, locateRequest, onLocated, mapProps.exploreTopInset, mapProps.selectedFocusBottomInset]);

  return <RoutePlotMap {...mapProps} ref={mapRef} onPanDrag={onPanDrag} initialViewport={initialViewport} onViewportChange={rememberViewport} onReady={onReady} />;
});
