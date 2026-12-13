import type { ServerResponse } from 'node:http';
import { gpxSegment, gpxSourceLines } from '../../lib/gpx-segments';
import { gpxPutInId, gpxTakeOutId, previousWinneboujouPair, routeAccessPoints, parsePaddleTimeHours } from '@paddletoday/api-contract';
import { buildGpx, buildIcs, estimateSegmentDurationMinutes, orientRouteCoordinates, tripPackFilename, type TripPackAccessPoint } from '@paddletoday/trip-pack';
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
  const previous = format === 'gpx' ? previousWinneboujouPair(slug) : null;
  const requestedTakeOut = requestUrl.searchParams.get('takeout');
  const takeOutId = previous && requestedPutIn === previous.putin && requestedTakeOut === previous.takeout
    ? gpxTakeOutId(slug, requestedTakeOut)
    : requestedTakeOut;
  const putIn = putInId ? selectPoint(points, putInId) : points[0];
  const takeOut = takeOutId ? selectPoint(points, takeOutId) : points.at(-1);
  const putInIndex = putIn ? points.indexOf(putIn) : -1;
  const takeOutIndex = takeOut ? points.indexOf(takeOut) : -1;
  if (!putIn || !takeOut || putInIndex < 0 || takeOutIndex <= putInIndex || !hasCoordinates(putIn) || !hasCoordinates(takeOut)) {
    return sendJson(response, 400, { requestId, error: 'invalid_access_selection', message: 'Choose available access points on this route, with the put-in before the take-out.' }, includeBody);
  }

  const measuredDistance = takeOut.mileFromStart - putIn.mileFromStart;
  const measuredFullDistance = points.length >= 2
    ? points[points.length - 1].mileFromStart - points[0].mileFromStart
    : 0;
  const distanceLabelMatch = river.logistics?.distanceLabel?.match(/(\d+(?:\.\d+)?)/);
  const fullDistance = measuredFullDistance > 0
    ? measuredFullDistance
    : (distanceLabelMatch ? Number(distanceLabelMatch[1]) : null);
  const proportionalDistance = fullDistance && points.length > 1
    ? fullDistance * ((takeOutIndex - putInIndex) / (points.length - 1))
    : null;
  const distanceMiles = measuredDistance > 0 ? measuredDistance : proportionalDistance;

  const fullTimeLabel = river.logistics?.estimatedPaddleTime;
  const isFullRoute = putInIndex === 0 && takeOutIndex === points.length - 1;
  const segmentTime = fullDistance && distanceMiles
    ? estimateSegmentDurationMinutes(`${fullDistance} mi`, fullTimeLabel, distanceMiles)
    : null;
  const paddleTimeDescription = isFullRoute || !fullTimeLabel
    ? fullTimeLabel ?? null
    : segmentTime
      ? `About ${segmentTime.min === segmentTime.max ? segmentTime.min : `${segmentTime.min}–${segmentTime.max}`} min for selected segment`
      : `Full route: ${fullTimeLabel}`;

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
      .map(toPackPoint),
    distanceMiles: distanceMiles ? Number(distanceMiles.toFixed(1)) : null,
    estimatedPaddleTime: paddleTimeDescription,
  };

  if (format === 'ics') {
    const schedule = calendarSchedule(requestUrl, river.logistics?.estimatedPaddleTime, distanceMiles, fullDistance);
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
  const snapped = gpxSegment(gpxSourceLines(slug, feature), putIn, takeOut);
  if (!snapped) {
    return sendJson(response, 409, { requestId, error: 'geometry_not_found', message: 'A canonical route line is not available for this segment.' }, includeBody);
  }

  const coordinates = orientRouteCoordinates(
    snapped.coordinates.map(([longitude, latitude]) => ({ latitude, longitude })),
    basePlan.putIn,
    basePlan.takeOut,
  );
  const body = buildGpx({
    ...basePlan,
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
    previous ? 'public, no-cache, must-revalidate' : 'public, max-age=86400, stale-while-revalidate=604800',
    includeBody,
    {
      'content-disposition': `attachment; filename="${tripPackFilename(basePlan, 'gpx')}"`,
      'x-request-id': requestId,
    },
  );
}

function selectPoint(points: ReturnType<typeof routeAccessPoints>, id: string | null) {
  return id ? points.find((point) => point.id === id) : undefined;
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

function calendarSchedule(requestUrl: URL, paddleTimeLabel?: string, distanceMiles?: number | null, fullDistanceMiles?: number | null) {
  const startValue = requestUrl.searchParams.get('start');
  const endValue = requestUrl.searchParams.get('end');
  if (startValue || endValue) {
    const start = parseDate(startValue);
    const end = parseDate(endValue);
    return start && end && end > start ? { start, end } : null;
  }

  const start = new Date();
  start.setUTCHours(start.getUTCHours() + 1, 0, 0, 0);
  const timeRange = parsePaddleTimeHours(paddleTimeLabel);
  const distanceRatio = distanceMiles && distanceMiles > 0 && fullDistanceMiles && fullDistanceMiles > 0
    ? Math.min(1, distanceMiles / fullDistanceMiles)
    : 1;
  const estimatedHours = timeRange
    ? timeRange.max * distanceRatio
    : (distanceMiles && distanceMiles > 0 ? distanceMiles / 2.2 : 3);
  const durationMinutes = Math.max(60, Math.round((estimatedHours + 1) * 60));
  return {
    start,
    end: new Date(start.getTime() + durationMinutes * 60 * 1000),
  };
}
