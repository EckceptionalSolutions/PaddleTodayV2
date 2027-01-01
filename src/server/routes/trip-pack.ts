import type { ServerResponse } from 'node:http';
import { allowsUnverifiedTrace, gpxSegment, prepareGpxTrace } from '../../lib/gpx-segments';
import { hasRestitchedGpx, gpxPutInId, gpxTakeOutId, previousGpxPairs } from '@paddletoday/api-contract/gpx-downloads';
import { isRouteLanding, routeAccessPoints, routeSelectionFacts } from '@paddletoday/api-contract';
import { buildGpx, buildIcs, tripPackFilename, type TripPackAccessPoint } from '@paddletoday/trip-pack';
import { getRiverBySlug } from '../../lib/rivers';
import { sendBinary, sendJson } from '../http';
import { loadRouteGeometry } from './river-geometry';
import { tripExportDetailsHref } from '../../lib/trip-actions';

export async function handleRiverTripPack(
  requestUrl: URL,
  response: ServerResponse,
  requestId: string,
  includeBody: boolean,
  slug: string,
  format: 'gpx' | 'ics',
) {
  const river = getRiverBySlug(slug);
  if (!river) return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody);

  const points = routeAccessPoints(river);
  const requestedPutIn = requestUrl.searchParams.get('putin');
  const putInId = format === 'gpx' ? gpxPutInId(slug, requestedPutIn, points) : requestedPutIn;
  // Saved Village Park calendars and GPX files both used a coordinate-based landing ID.
  const previous = format === 'gpx' || slug === 'milwaukee-river-lime-kiln-village-park' ? previousGpxPairs(slug) : [];
  const requestedTakeOut = requestUrl.searchParams.get('takeout');
  const legacyPair = previous.some(pair => requestedPutIn === pair.putin && requestedTakeOut === pair.takeout);
  const takeOutId = requestedTakeOut && legacyPair
    ? gpxTakeOutId(slug, requestedTakeOut)
    : requestedTakeOut;
  const oldJacksPair = legacyPair && points.length === 2 && slug.startsWith('jacks-fork-river-');
  const putIn = oldJacksPair ? points[0] : putInId ? selectPoint(points, putInId, river.putIn, points[0]) : points[0];
  const takeOut = oldJacksPair ? points[1] : takeOutId ? selectPoint(points, takeOutId, river.takeOut, points.at(-1)) : points.at(-1);
  const putInIndex = putIn ? points.indexOf(putIn) : -1;
  const takeOutIndex = takeOut ? points.indexOf(takeOut) : -1;
  if (!putIn || !takeOut || putInIndex < 0 || takeOutIndex <= putInIndex || !hasCoordinates(putIn) || !hasCoordinates(takeOut)) {
    return sendJson(response, 400, { requestId, error: 'invalid_access_selection', message: 'Choose available access points on this route, with the put-in before the take-out.' }, includeBody);
  }

  if (!isRouteLanding(putIn) || !isRouteLanding(takeOut)) {
    return sendJson(response, 409, { requestId, error: 'unverified_access_pair',
      message: 'Choose a launch and landing. Navigation landmarks cannot be used as access points.' }, includeBody);
  }

  const { connected, distanceMiles, minutes, timeLabel } = routeSelectionFacts(river, points, putIn.id, takeOut.id);
  // A canonical trace for a selected pair can still be exported without
  // estimating how long an unreviewed portion of a route family will take.
  const traceOnly = format === 'gpx' && allowsUnverifiedTrace(river);
  if (!connected && !traceOnly) {
    return sendJson(response, 409, { requestId, error: 'unverified_access_pair', message: 'A continuous route between these access points has not been verified.' }, includeBody);
  }

  const basePlan = {
    routeSlug: river.slug,
    riverName: river.name,
    reach: river.reach,
    routeUrl: `https://paddletoday.com${tripExportDetailsHref(river.slug, new URLSearchParams({ putin: putIn.id, takeout: takeOut.id }))}`,
    putIn: toPackPoint(putIn),
    takeOut: toPackPoint(takeOut),
    intermediateAccessPoints: points
      .slice(putInIndex + 1, takeOutIndex)
      .filter(hasCoordinates)
      .map(point => isRouteLanding(point) ? toPackPoint(point) : {
        ...toPackPoint(point), note: ['Navigation landmark only. Choose a public landing for access.', point.note].filter(Boolean).join(' '),
      }),
    distanceMiles: distanceMiles ? Number(distanceMiles.toFixed(1)) : null,
    estimatedPaddleTime: timeLabel,
  };

  if (format === 'ics') {
    const schedule = calendarSchedule(requestUrl, minutes?.max);
    if (!schedule) {
      return sendJson(response, 400, { requestId, error: 'invalid_schedule', message: 'Calendar export requires valid start and end times.' }, includeBody);
    }
    const body = buildIcs({ ...basePlan, launchAt: schedule.start, expectedTakeOutAt: schedule.end });
    return sendBinary(
      response,
      200,
      Buffer.from(body, 'utf8'),
      'text/calendar; charset=utf-8',
      'no-store',
      includeBody,
      {
        'content-disposition': `attachment; filename="${tripPackFilename(basePlan, 'ics')}"`,
        'x-request-id': requestId,
      },
    );
  }

  const feature = await loadRouteGeometry(slug);
  const snapped = gpxSegment(prepareGpxTrace(slug, feature), putIn, takeOut);
  if (!snapped) {
    return sendJson(response, 409, { requestId, error: 'geometry_not_found', message: 'A canonical route line is not available for this segment.' }, includeBody);
  }

  const coordinates = snapped.coordinates.map(([longitude, latitude]) => ({ latitude, longitude }));
  const body = buildGpx({
    ...basePlan,
    ...(connected ? {} : { estimatedPaddleTime: 'Unverified section. Confirm the itinerary and access before use.' }),
    routeCoordinates: coordinates,
    geometryDescription: feature?.properties?.planningLineDescription ?? (
      feature?.properties?.generalizedPlanningLine
        ? 'Generalized shoreline planning line. Verify dock approaches and local navigation; not a surveyed navigation track.'
        : feature?.properties?.traceMode === 'curated-access-fallback'
          ? 'Approximate planning line based on access points and route references. Verify the water route, landings and any portages before use.'
          : undefined
    ),
  });
  return sendBinary(
    response,
    200,
    Buffer.from(body, 'utf8'),
    'application/gpx+xml; charset=utf-8',
    previous.length || hasRestitchedGpx(slug) ? 'public, no-cache, must-revalidate' : 'public, max-age=86400, stale-while-revalidate=604800',
    includeBody,
    {
      'content-disposition': `attachment; filename="${tripPackFilename(basePlan, 'gpx')}"`,
      'x-request-id': requestId,
    },
  );
}

function selectPoint(
  points: ReturnType<typeof routeAccessPoints>, id: string,
  original: { id?: string; name: string; latitude?: number; longitude?: number } | undefined,
  boundary: ReturnType<typeof routeAccessPoints>[number] | undefined,
) {
  const match = points.find(point => point.id === id);
  if (match || !original || original.id || !boundary) return match;
  // Preserve a saved link using a legacy, ID-less alias of this exact boundary.
  return id === [original.name, original.latitude, original.longitude].join(':')
    && original.latitude === boundary.latitude && original.longitude === boundary.longitude ? boundary : undefined;
}

function hasCoordinates<T extends { latitude?: number; longitude?: number }>(point: T | undefined): point is T & { latitude: number; longitude: number } {
  return Boolean(point && Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
}

function toPackPoint(point: { id?: string; name: string; latitude: number; longitude: number; note?: string }): TripPackAccessPoint {
  return { id: point.id, name: point.name, latitude: point.latitude, longitude: point.longitude, note: point.note };
}

function parseDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function calendarSchedule(requestUrl: URL, upperMinutes?: number) {
  const startValue = requestUrl.searchParams.get('start');
  const endValue = requestUrl.searchParams.get('end');
  if (startValue || endValue) {
    const start = parseDate(startValue);
    const end = parseDate(endValue);
    return start && end && end > start ? { start, end } : null;
  }

  if (!upperMinutes) return null;
  const start = new Date();
  start.setUTCHours(start.getUTCHours() + 1, 0, 0, 0);
  const durationMinutes = upperMinutes + 60;
  return {
    start,
    end: new Date(start.getTime() + durationMinutes * 60 * 1000),
  };
}
