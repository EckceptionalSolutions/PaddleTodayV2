import { readFileSync } from 'node:fs';
import { listRivers } from '../../src/lib/rivers';
import { routeInventory } from '../../src/data/rivers';
import { coordinateWithheldRouteSlugs } from '../../src/data/generated/withheld-route-slugs';
import { routeAccessReviewHolds } from '../../src/data/route-access-review-holds';
import { routeCoordinateReviewReleases } from '../../src/data/route-coordinate-review-releases';
import { expect, it } from 'vitest';
import { checkCoordinateHolds, expectedCoordinateHolds } from './coordinate-holds';

it('checks generated holds and failed endpoints against the actual published catalog', () => {
  const suggestions = JSON.parse(readFileSync('docs/route-coordinate-suggestions.json', 'utf8'));
  const audit = JSON.parse(readFileSync('docs/route-coordinate-river-audit.json', 'utf8'));
  const { expected } = expectedCoordinateHolds({
    inventory: routeInventory, suggestions: suggestions.items,
    manual: routeAccessReviewHolds, reviewed: routeCoordinateReviewReleases,
  });
  const coverage = checkCoordinateHolds(expected, new Set(coordinateWithheldRouteSlugs),
    new Set(listRivers().map(route => route.slug)), audit.endpoints);
  expect(coverage).toMatchObject({
    missingFromHold: [], staleHolds: [], publishedFailures: [], publishedHolds: [], holdCoveragePasses: true,
  });
});

const inputs = {
  suggestions: [{ routeId: 'a' }, { routeId: 'a' }, { routeId: 'b' }],
  manual: { c: 'verify the landing' },
  reviewed: { b: 'review record' },
  inventory: ['a', 'b', 'c'].map(id => ({ id })),
};

it('uses documented review releases and counts a route only once', () => {
  expect(expectedCoordinateHolds(inputs)).toEqual({ expected: ['a', 'c'], released: ['b'] });
  expect(() => expectedCoordinateHolds({ ...inputs, reviewed: { absent: 'review' } })).toThrow(/inventory/);
});

it('retains failures in the audit while checking they are not public', () => {
  const endpoints = [{ routeId: 'a', severity: 'failure' }, { routeId: 'a', severity: 'failure' }];
  const report = checkCoordinateHolds(['a'], new Set(['a']), new Set(['b']), endpoints);
  expect(report).toMatchObject({ failedRouteCount: 1, failedRoutesWithheld: 1, holdCoveragePasses: true });
  expect(checkCoordinateHolds([], new Set(), new Set(['a']), endpoints)).toMatchObject({
    holdCoveragePasses: false, publishedFailures: ['a'],
  });
});

it('detects stale holds, missing holds and published manual holds independently', () => {
  expect(checkCoordinateHolds(['a'], new Set(), new Set(), [])).toMatchObject({ missingFromHold: ['a'], holdCoveragePasses: false });
  expect(checkCoordinateHolds([], new Set(['a']), new Set(), [])).toMatchObject({ staleHolds: ['a'], holdCoveragePasses: false });
  expect(checkCoordinateHolds(['a'], new Set(['a']), new Set(['a']), [])).toMatchObject({ publishedHolds: ['a'], holdCoveragePasses: false });
});
