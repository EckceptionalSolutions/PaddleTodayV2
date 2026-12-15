// Offline. Replay every published access pair against the actual export handler.
import assert from 'node:assert/strict';
import type { ServerResponse } from 'node:http';
import {
  boundedPaddleTimeHours, fitsPaddleTimeLimit, formatPaddleTimeLabel, fullRouteDistanceMiles, parsePaddleTimeHours,
  routeAccessPoints, routeSelectionFacts, buildRouteSegments,
} from '@paddletoday/api-contract';
import { routeAccessReviewHolds } from '../../src/data/route-access-review-holds';
import { distanceReview } from '../../src/lib/route-estimate-review';
import { listAllRiversForAudit, listRivers, WITHHELD_ROUTE_SLUGS } from '../../src/lib/rivers';
import { routeEndpointLimitFeet } from '@paddletoday/geo';
import { availableGpxSegments } from '../../src/lib/gpx-segments';
import { loadBuildRouteGeometry } from '../../src/server/routes/river-geometry';
import { handleRiverTripPack } from '../../src/server/routes/trip-pack';

const source = new Map(listAllRiversForAudit().map(route => [route.slug, route]));
const routes = listRivers();
// Keep a withdrawn itinerary visible in the audit without adding it to public
// denominators, segments, GPX samples or route recommendations.
const withdrawn = [...distanceReview].filter(slug => WITHHELD_ROUTE_SLUGS.has(slug)).map(slug => {
  assert.ok(!routes.some(route => route.slug === slug), slug);
  assert.ok(source.has(slug) && routeAccessReviewHolds[slug], slug);
  return { slug, reason: routeAccessReviewHolds[slug] };
});
const review = [];
const unavailablePairs = [];
const traceOnly = [];
const exportsByStatus: Record<string, number> = {};
const totals = { routes: routes.length, geographic: 0, unparsed: 0, ambiguous: 0, before3h: 0,
  after3h: 0, pairs: 0, timedPairs: 0, filterSegments: 0, downloadable: 0, defaults: 0 };

for (const route of routes) {
  // Check public estimates after holds. The independent audit below still
  // uses the source label, including estimates withheld from presentation.
  const estimate = route.logistics?.estimatedPaddleTime ?? '';
  const published = parsePaddleTimeHours(estimate);
  for (const style of ['mobile', 'web'] as const) {
    const chip = formatPaddleTimeLabel(estimate, style);
    const rendered = parsePaddleTimeHours(chip);
    const message = [route.slug, style, chip].join(' / ');
    assert.equal(!!boundedPaddleTimeHours(chip), !!boundedPaddleTimeHours(estimate), message);
    assert.equal(fitsPaddleTimeLimit(chip, Infinity), fitsPaddleTimeLimit(estimate, Infinity), message);
    if (!published) assert.equal(rendered, null, message);
    else {
      assert.ok(rendered, message);
      for (const key of ['min', 'max'] as const) {
        assert.ok(Math.abs(rendered[key] - published[key]) * 60 <= 0.501, message);
      }
      if (/\bone[ -]way\b/i.test(estimate)) assert.match(chip, /one way/i, message);
      if (/\bovernight\b/i.test(estimate)) assert.match(chip, /overnight/i, message);
    }
  }
  const raw = source.get(route.slug)!;
  const label = raw.logistics?.estimatedPaddleTime ?? '';
  const distance = raw.logistics?.distanceLabel ?? '';
  const miles = distance.match(/^(?:about |~\s*|approx\.? )?(\d+(?:\.\d+)?) (?:river )?mi(?:les?)?\b/i);
  const hours = parsePaddleTimeHours(label);
  // Freeze the original review screen separately from the new filter.
  const before = !!hours && hours.max <= 3 && !/\b(?:overnight|multi[- ]?day|days|at least|more than|minimum|or more|over)\b|\d\s*\+/i.test(label);
  const ambiguous = before && /longer|more|full day|plus|depending/i.test(label);
  const after = fitsPaddleTimeLimit(route.logistics?.estimatedPaddleTime ?? '', 3);
  const a = raw.putIn!, b = raw.takeOut!;
  const rad = Math.PI / 180;
  const u = rad * (a.latitude! - b.latitude!) / 2, v = rad * (a.longitude! - b.longitude!) / 2;
  const chord = Number((7917.5 * Math.asin(Math.sqrt(Math.sin(u) ** 2 + Math.cos(a.latitude! * rad)
    * Math.cos(b.latitude! * rad) * Math.sin(v) ** 2))).toFixed(2));
  const conflict = !!miles && chord > Number(miles[1]) * 1.1 && chord - Number(miles[1]) > 0.5;
  if (conflict) {
    totals.geographic++;
    assert.equal(fullRouteDistanceMiles(route), null, route.slug);
    assert.equal(boundedPaddleTimeHours(route.logistics?.estimatedPaddleTime), null, route.slug);
  }
  if (!hours) totals.unparsed++;
  if (ambiguous) totals.ambiguous++;
  if (before) totals.before3h++;
  if (after) totals.after3h++;
  if (conflict || !hours || ambiguous) review.push({
    slug: route.slug, distance, ...(conflict ? { lowerBoundMiles: chord } : {}), label, before, after,
    review: conflict ? 'verify_endpoints_and_distance' : !hours ? 'no_numeric_hours'
      : !boundedPaddleTimeHours(label) ? 'open_ended' : after ? 'conditional_estimate' : 'extra_time',
    sources: [...new Set(raw.sourceLinks.map(link => link.url))],
  });

  const points = routeAccessPoints(route);
  if (points.length < 2) unavailablePairs.push({ slug: route.slug, fullRoute: true, outcome: 'no_distinct_landing' });
  const segments = buildRouteSegments(route);
  const offered = availableGpxSegments(route, await loadBuildRouteGeometry(route.slug));
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
    totals.pairs++;
    const from = points[i].id, to = points[j].id;
    const pair = routeSelectionFacts(route, points, from, to);
    if (pair.minutes) totals.timedPairs++;
    if (pair.connected && !pair.fullRoute && estimate) {
      for (const style of ['mobile', 'web'] as const) {
        const chip = formatPaddleTimeLabel(pair.timeLabel, style);
        if (!pair.minutes) assert.match(chip, /^Full route:/, route.slug);
        else if (!fitsPaddleTimeLimit(estimate, Infinity)) assert.equal(fitsPaddleTimeLimit(chip, Infinity), false, route.slug);
      }
    }
    const segment = segments.find(s => s.putIn.id === from && s.takeOut.id === to);
    if (segment) {
      totals.filterSegments++;
      assert.equal(segment.distanceMiles, pair.distanceMiles, route.slug);
      assert.deepEqual(segment.estimatedHours, pair.minutes
        ? { min: pair.minutes.min / 60, max: pair.minutes.max / 60 } : null, route.slug);
    }
    const url = new URL('https://offline.invalid/trip.gpx');
    url.search = new URLSearchParams({ putin: from, takeout: to }).toString();
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(data: Buffer) { body = String(data); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(url, response, 'offline', true, route.slug, 'gpx');
    assert.equal(offered.some(([a, b]) => a === from && b === to), status === 200,
      'Route page and download disagree for ' + [route.slug, from, to].join(' / '));
    const outcome = status === 200 ? 'gpx' : JSON.parse(body).error;
    exportsByStatus[outcome] = (exportsByStatus[outcome] ?? 0) + 1;
    if (status !== 200) {
      unavailablePairs.push({ slug: route.slug, from, to, fullRoute: pair.fullRoute, outcome });
      assert.ok(['geometry_not_found', 'unverified_access_pair'].includes(outcome), route.slug);
      continue;
    }
    // Check the serialized track itself. Waypoints can be correct even when
    // the exported line is only a fragment many miles from both landings.
    const vertices = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)];
    assert.ok(vertices.length >= 2, route.slug);
    for (const [point, vertex] of [[points[i], vertices[0]], [points[j], vertices.at(-1)!]] as const) {
      const lat = Number(vertex[1]), lon = Number(vertex[2]);
      const y = (point.latitude! - lat) * rad / 2, x = (point.longitude! - lon) * rad / 2;
      const feet = 7917.5 * 5280 * Math.asin(Math.sqrt(Math.sin(y) ** 2
        + Math.cos(point.latitude! * rad) * Math.cos(lat * rad) * Math.sin(x) ** 2));
      assert.ok(feet <= routeEndpointLimitFeet(route.slug), route.slug + ' misses ' + point.id + ' by ' + feet + ' ft');
    }
    totals.downloadable++;
    if (pair.fullRoute) totals.defaults++;
    if (!pair.connected) {
      traceOnly.push({ slug: route.slug, from, to });
      assert.ok(body.includes('Unverified section.'), route.slug);
      assert.equal(pair.minutes, null, route.slug);
    }
    assert.equal(body.includes('Planned distance: '), !!pair.distanceMiles, route.slug);
    if (pair.distanceMiles) assert.ok(body.includes('Planned distance: ' + pair.distanceMiles.toFixed(1) + ' mi.'), route.slug);
    if (pair.minutes && !pair.fullRoute) assert.ok(body.includes(pair.timeLabel!), route.slug);
    if (conflict) assert.ok(body.includes('Time unknown until mileage is verified'), route.slug);
  }
}
console.log(JSON.stringify({ totals, exportsByStatus, review, withdrawn, unavailablePairs, traceOnly }, null, 2));
