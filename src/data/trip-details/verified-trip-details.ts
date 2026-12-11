import type { River, RiverTripDetails } from '../../lib/types';

export function verifiedTripDetailsFromRoutes(routes: readonly River[]): Record<string, RiverTripDetails> {
  return Object.fromEntries(routes.map((route) => [
    route.id,
    {
      putIn: route.putIn!,
      takeOut: route.takeOut!,
      logistics: route.logistics!,
      accessPoints: route.accessPoints,
      continuityStatus: 'verified' as const,
    },
  ]));
}
