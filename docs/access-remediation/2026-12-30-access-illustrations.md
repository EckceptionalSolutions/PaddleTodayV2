# Access illustrations and GPX downloads, December 30, 2026

The [Kinderhook Creek guide](https://www.americanwhitewater.org/content/River/view/river-detail/10620/main) is the listed source for the East Nassau to Valatie trip. PaddleToday lists 18.7 miles. The public file contained seven points forming six straight sections totaling 10.65 miles. Its longest step was 2.30 miles. The file returned HTTP 200 even though the route had no verified channel trace. Withdraw this outline from maps and saved trips and remove the fallback coordinates.

## Catalog check

On revision `e56b7d5db`, compare each public route asset with the source assigned by `scripts/generate-canonical-river-geometries.ts`. The shared `pendingTraceSource` identifies access anchors explicitly awaiting a river trace. Of 280 such routes, 277 offered at least one GPX selection. Three already offered none. None had a full-route review date. The same trace mode also contains separately sourced routes, so trace mode alone cannot identify this problem.

Withhold the 377 selections using these pending traces, including shortened sections and old links. Keep other access illustrations for orientation with a dashed line and a planning warning on the route page. Calendar exports still follow landing and scheduling rules. A previously downloaded file cannot be recalled from a device.

To check the catalog, run `node --import tsx scripts/research/audit-gpx-downloads.ts`. The audit exercises GET and HEAD for every ordered landing pair. Across 2,550 routes and 4,136 pairs, 2,755 selections remain available. All 2,755 matched the previous availability list after excluding only the pending group. This check verifies download behavior, not navigability.

## Restoration

Verify a complete route from the actual put-in through each required exit, legal carry and re-entry to the take-out. Replace the illustration with the reviewed geometry and its documented source, then check every landing pair in the map and file. Update the link version when replacing an old cached file. For Kinderhook Creek, also clear the explicit hold and replace the warning in the guide and mobile data after the full review.
