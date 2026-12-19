import { Children, isValidElement, useLayoutEffect, useRef, type ReactNode } from 'react';

// Fabric sorts native children by zIndex even when it's a marker prop.
// Let MapKit apply the same layer without reordering the React children.
export function markerLayer(platform: string, layer: number) {
  return platform === 'ios' ? { mapKitZIndex: layer } : { zIndex: layer };
}

// With Fabric's legacy view adapter, an append reaches AIRMap immediately.
// A middle insertion waits for finalizeUpdates on the map, which a change
// to its children alone doesn't guarantee. Keep surviving views in their
// committed order. Only new markers and overlays should need mounting.
export function orderMapKitChildren(previous: readonly string[], children: ReactNode) {
  const pending = new Map(Children.toArray(children).filter(isValidElement)
    .map(child => [String(child.key), child] as const));
  const ordered = [];
  for (const key of previous) {
    const child = pending.get(key);
    if (child) {
      ordered.push(child);
      pending.delete(key);
    }
  }
  return [...ordered, ...pending.values()];
}

export function MapKitChildren({ children }: { children: ReactNode }) {
  const committed = useRef<string[]>([]);
  const ordered = orderMapKitChildren(committed.current, children);
  useLayoutEffect(() => {
    committed.current = ordered.map(child => String(child.key));
  });
  return ordered;
}
