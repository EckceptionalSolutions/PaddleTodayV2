import { incomingRouteLink } from '../src/lib/incoming-route-link';
import { stageSharedTrip } from '../src/lib/shared-trip-entry';

export async function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const target = incomingRouteLink(path);
  return target.startsWith('/trips?') && /[?&](view|invite|shared)=/.test(target)
    ? stageSharedTrip(target) : target;
}
