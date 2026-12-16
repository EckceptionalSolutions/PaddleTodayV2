import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import type { QueryClient } from '@tanstack/react-query';

export type RoutePreview = Pick<RiverSummaryApiItem['river'], 'name' | 'reach' | 'state' | 'distanceLabel' | 'estimatedPaddleTime'>;

// Read only public boards already in memory. No placeholder detail, decision,
// access points or alerts may be derived from a board while details load.
export function cachedRoutePreview(client: QueryClient, slug: string, families: readonly string[]): RoutePreview | undefined {
  if (!slug) return;
  let newest = -1;
  let preview: RoutePreview | undefined;
  for (const { state, queryKey } of client.getQueryCache().getAll()) {
    if (typeof queryKey[0] !== 'string' || !families.includes(queryKey[0]) ||
        state.isInvalidated || state.dataUpdatedAt <= newest || state.status !== 'success') continue;
    const rows = (state.data as { rivers?: RiverSummaryApiItem[] } | undefined)?.rivers;
    if (!Array.isArray(rows)) continue;
    const match = rows.find(row => row?.river?.slug === slug)?.river;
    if (!match?.name || !match.reach) continue;
    const { name, reach, state: routeState, distanceLabel, estimatedPaddleTime } = match;
    if (![name, reach, routeState, distanceLabel, estimatedPaddleTime].every(v => typeof v === 'string')) continue;
    preview = { name, reach, state: routeState, distanceLabel, estimatedPaddleTime };
    newest = state.dataUpdatedAt;
  }
  return preview;
}
