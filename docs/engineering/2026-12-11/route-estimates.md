# Route distance and time review · December 12, 2026

Run `node --import tsx scripts/research/audit-paddle-estimates.ts` from the repository root. The offline JSON report contains raw labels, source links, review outcomes, every withheld access pair and every geometry-only export. It runs the GPX handler against the local catalog. No public changes or provider calls are required.

## Geography

The December 11 test reproduced 15 conflicts. Each label is shorter than the great-circle separation by over 10% and over half a mile. The last column is a lower bound used for review only. A mapped endpoint can also be wrong. No replacement mileage is inferred. The public projection keeps the route, names, notes, coordinates, hazards and links. Its mileage and timing are held. The raw inventory retains estimates for rechecking.

| Route | Listed mi | Lower bound mi |
|---|---:|---:|
| Russian, Cloverdale to Del Rio Woods | 15.2 | 17.15 |
| Merrimack, Intervale to Bow | 14.2 | 17.52 |
| Merrimack, Intervale to Lambert | 17.6 | 19.41 |
| Merrimack, Sewalls Falls to Lambert | 7.8 | 9.69 |
| Grass, Pyrites to Canton | 6 | 6.98 |
| Salmon, Rough Creek to Yankee Fork | 4.2 | 6.14 |
| West Fork Bruneau, Rowland to Indian Hot Springs | 34 | 43.64 |
| Kennebec, Gardiner to Bath | 17 | 20.88 |
| Penobscot, T3 R11 to Medway | 21 | 33.75 |
| Penobscot, Winn to Lincoln | 11 | 12.21 |
| Penobscot, Eddington to Orrington | 11 | 12.13 |
| Androscoggin, Hanover to Mexico | 11 | 12.76 |
| Androscoggin, Turner to Durham | 15 | 16.83 |
| Saint Croix, Calais to Robbinston | 10 | 11.02 |
| St. John, Fort Kent to Van Buren | 25 | 31.84 |

### Source checks and limits

- All 16 Maine endpoint coordinate pairs matched the [state launch inventory](https://www.maine.gov/dacf/parks/water_activities/boating/public_boat_launches/boat_sites.shtml). The site IDs in table order are 11100/23020, 21842/19420, 19610/19380, 19180/19500, 17120/17190, 01120/01020, 29070/29380 and 03200/03610. This verifies an inventory match only. [Penobscot trail access](https://www.penobscotriverpaddlingtrail.org/index.php/campsites-and-access-points/) is reconciled below for the two corrected reaches.
- [New Hampshire access records](https://www.merrimackvalleypaddlers.com/access/public-access-2015.html) match the Intervale, Bow and Lambert coordinates. The list is historical. Recheck Sewalls Falls, route continuity and current access before clearing the holds.
- [CanWePaddle](https://canwepaddle.com/rivers/new-york/grass-river-pyrites-to-canton/) supports the six-mile label. [New York DEC](https://dec.ny.gov/things-to-do/boating/launch-sites/st-lawrence-county) matches the mapped Canton access. Verify whether the named reach ends at another landing.
- [Cloverdale](https://www.cloverdale.net/484/Trails-and-Open-Spaces) and [Sonoma County Tourism](https://www.sonomacounty.com/outdoor-activities/del-rio-woods/) identify the Russian River access context. Neither supplied a verified matching route trace.
- [BLM Bruneau guide](https://www.blm.gov/sites/default/files/documents/files/Media-Center_Public-Room_Idaho_Bruneau-Jarbidge-Owyhee_BoaterGuide.pdf) and [Upper Salmon guide](https://www.blm.gov/sites/default/files/documents/files/Media-Center_Public-Room_Idaho_Upper-Salmon-river_BoaterGuide.pdf) did not establish these exact pair distances. Rough Creek to Yankee Fork needs a trace specific to the selected subsection. Rowland needs coordinate and access verification. No conclusion about present navigability follows from these checks.

### December 12 follow-up on the Penobscot

Two of the original 15 conflicts have published river mile markers at both mapped ramps. The table above records the original inputs. The corrections retain both route IDs, access IDs and coordinates. The other 13 remain flagged for review. Independent access withdrawals take precedence over displaying any route.

- [Trail access points](https://www.penobscotriverpaddlingtrail.org/index.php/campsites-and-access-points/) place Winn at mile 17 and South Lincoln at mile 30. The [day trip guide](https://www.penobscotriverpaddlingtrail.org/index.php/elementor-1142/) also gives 13 miles. The previous 11 miles ends at the separate Lincoln ramp at mile 28.
- Eddington Boat Launch at mile 71.2 to South Orrington at mile 87 gives 15.8 miles. [Map 9](https://www.penobscotriverpaddlingtrail.org/wp-content/uploads/2023/10/PRPT-map-9.pdf) identifies Veazie Rapids and Treat Falls. [Map 10](https://www.penobscotriverpaddlingtrail.org/wp-content/uploads/2023/10/PRPT-map-10.pdf) covers the tidal section and landing. The catalog conservatively classifies the reach as advanced. This is an editorial judgment.
- Both times stay unknown. Tests check the landing coordinates, distance, duration filters and selected-pair GPX availability. These checks do not establish current access or a navigable GPS track.

## Timing

Across 2,542 public routes, the original 313 unparsed and 333 potentially ambiguous labels reproduce. The three queues overlap, covering 656 distinct routes. No numeric time was assigned to an unparsed label. The ambiguity screen is deliberately broad. In the review file a geographic hold takes precedence over timing flags.

A paddle-time filter uses the upper end of the stated water range. The stricter planner limit also excludes explicit additional time such as a shuttle. Flow-dependent estimates remain conditional. No door-to-door deadline is guaranteed. The three-hour planner predicate matched 456 before and 259 after. These counts include the whole catalog before separate accessibility and readiness checks.

The selected-pair estimate uses the share of measured route mileage, rounded up to a whole minute at the upper end. It assumes uniform progress and cannot localize delays. With no usable range, the app keeps timing unset and calendar export needs explicit times. Unmeasured intermediate segments cannot inherit distance from their index.

## Access and export replay

- 4,147 ordered pairs after collapsing duplicate boundary aliases and excluding water-only turnaround destinations. 2,563 have calculated time ranges. All 1,183 shortened filter choices agreed with the shared pair calculation.
- 4,013 GPX files returned. This includes 207 condition-family traces with uncertainty text and no inferred distance or duration. Five intermediate Potomac combinations lack reviewed connecting links. Another 129 pairs lack usable geometry.
- 2,510 default trips remain downloadable. The 32 unavailable default routes match the earlier audit, including four without a distinct landing. Old aliases resolve only when the original name and coordinates match the same boundary.
- The earlier 4,186-pair total included synthetic duplicate boundaries and water turnarounds. Do not interpret this change as a measured gain in field coverage.

## December 12 track verification

A successful response, correct waypoints and a distance in the file can coexist with a track that ends miles from its landing. The replay now compares route-page availability with the export handler and checks the first and last serialized track points against the selected accesses, in order. Rebuild the site before replaying after a branch switch. The runtime can read dist ahead of public, so stale output can produce a genuine discrepancy.

- Use the same per-route endpoint limits as the canonical geometry generator. The ordinary limit is 500 feet at each end. The existing 1,000 and 2,000 foot exceptions are explicit in packages/geo/src/route-endpoint-limits.ts. A close launch cannot compensate for a distant take-out. These are engineering checks for matching a line to an access point. They do not certify a navigable channel, a safe passage around obstacles or public access.
- Prefer a clipped line that passes both limits. If stitching missed a fork, retry the existing network algorithm on connected source parts. Do not bridge detached components to force a download. If no candidate matches, omit that pair from web downloads and return 409 for direct GPX requests. Keep access notes and independently supported distances. The mobile trip preview and selected offline outline use the same check. Reopening an older offline packet suppresses an incomplete selected line while retaining the itinerary.
- The original figures above record response availability before this validation. On the distance branch alone, the new replay checks 4,147 access pairs. Of these, 3,353 return a matching track, including 2,182 defaults. Winn to South Lincoln retains 13 miles but has no matching line. Eddington to South Orrington retains both its 15.8 miles and its GPX. Neither has verified hourly timing. The separate safety withdrawals further reduce the counts when combined.
- Release the API and public page changes together after approval. Test old clients, cached pages, offline revisions and a fresh export. Existing downloaded files cannot be recalled. If access checks regress, disable affected exports and retain source holds until corrected. Restore an export with evidence from a reviewed trace and both selected endpoints. Check distances and hazards separately. The regional Explore overview and full-route reference outlines are outside the selected-track check.

## Release and recovery

Review the remaining 13 holds and the excluded combinations with route owners. Refresh catalogs, generated pages, snapshots and cached exports together after approval. Recheck default links, selection, unavailable times, calendar validation and preexisting offline packets on installed clients. Stop promotion if old and new clients disagree. Keep disputed measurements withheld while reverting affected projections or fixing the source data. Recheck exact landings and a route trace before removing any hold.
