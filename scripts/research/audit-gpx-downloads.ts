import assert from 'node:assert/strict';
import type { ServerResponse } from 'node:http';
import { routeAccessPoints } from '@paddletoday/api-contract';
import { availableGpxSegments } from '../../src/lib/gpx-segments';
import { listRivers } from '../../src/lib/rivers';
import { tripActionLinks } from '../../src/lib/trip-actions';
import { loadBuildRouteGeometry } from '../../src/server/routes/river-geometry';
import { handleRiverTripPack } from '../../src/server/routes/trip-pack';

const unavailable: string[] = [];
let pairs = 0;
let downloads = 0;
const rivers = listRivers();

for (const river of rivers) {
  const segments = availableGpxSegments(river, await loadBuildRouteGeometry(river.slug));
  const points = routeAccessPoints(river);
  const links = tripActionLinks(river);
  if (!links.gpx || !segments.some(([a, b]) => a === links.putInId && b === links.takeOutId)) {
    unavailable.push(river.slug);
  }
  for (const [index, start] of points.entries()) {
    for (const end of points.slice(index + 1)) {
      const url = new URL(`/api/rivers/${river.slug}/trip.gpx`, 'https://paddletoday.com');
      url.search = new URLSearchParams({ putin: start.id, takeout: end.id }).toString();
      const visible = segments.some(([a, b]) => a === start.id && b === end.id);
      for (const includeBody of [false, true]) {
        let status = 0;
        let type = '';
        let body: Buffer | undefined;
        const response = {
          writeHead(code: number, headers: Record<string, string>) { status = code; type = headers['content-type']; },
          end(payload?: Buffer) { body = payload; },
        } as unknown as ServerResponse;
        await handleRiverTripPack(url, response, 'catalog-audit', includeBody, river.slug, 'gpx');
        assert.equal(status === 200, visible, `${url} returned ${status} with visible=${visible}`);
        if (visible) {
          assert.match(type, /^application\/gpx\+xml/);
          if (includeBody) assert.match(body?.toString() ?? '', /<trkpt\s/);
          else assert.equal(body, undefined);
        }
      }
      pairs++;
      if (visible) downloads++;
    }
  }
}
console.log(JSON.stringify({ routes: rivers.length, defaultDownloads: rivers.length - unavailable.length,
  orderedPairs: pairs, downloadablePairs: downloads, unavailableDefaultRoutes: unavailable }, null, 2));
