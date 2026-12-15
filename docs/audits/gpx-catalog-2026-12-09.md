# GPX catalog review, December 9, 2026

The public catalog contains 2,542 routes. The default access pair produced a GPX file on 2,474 routes before this change and 2,500 afterward. Eleven routes received a watercourse trace. Fifteen same-launch trips regained their full-route download, including two whose stored line stopped at the turnaround.

Run `npx tsx scripts/research/audit-gpx-downloads.ts` from the repository root to list every remaining unavailable default route. It checks each ordered access pair against the page’s availability data and both HTTP methods in the actual exporter. It verifies a GPX content type, track points on GET, and an empty body on HEAD. The audit covers exportability. The field accuracy of all previously published tracks was outside this review.

The [follow-up source review](gpx-source-review-2026-12-09.md) covers all 42 remaining routes and restores 10 more downloads.

## Geometry repairs

| Routes | Evidence and change |
| --- | --- |
| Blackfoot, Johnsrud to Angevine and K. Ross Toole, and Scotty Brown to Russell Gates | Clipped existing reviewed USGS Blackfoot network traces. The Russell Gates endpoint also matches the river station in the Russell Gates to Roundup trace. Its published access marker is inland. Source asset IDs are recorded with each new route line. |
| Lower Red River, Wolf Section IV, Menominee at Piers Gorge, and Namekagon from Springbrook | Clipped connected, same-name Wisconsin DNR centerlines to the catalog access pair. Both ends of each line are within 250 feet of their access markers. The route assets record the DNR feature IDs. [Wisconsin DNR hydrography](https://dnrmaps.wi.gov/arcgis/rest/services/WT_SWDV/WY_INLAND_WATER_RESOURCES/MapServer/2) |
| Slippery Rock, Rio Grande at Santa Elena, South Fork Ogden, and Tyler Forks | Clipped the American Whitewater reach linked from each route. Both ends of each line are within 205 feet of their access markers. Each asset records the reach URL. GPX descriptions explain how to interpret the line near access points, rapids, and carries. |
| Eleven New York and four Wyoming same-launch trips | Assigned the return landing its own position in the access sequence. The Roeliff Jansen Kill and Owego Creek tracks now retrace their documented outbound course back to the public launch. The other thirteen trips already had a closed planning line. |

## Remaining default routes

| Reason to keep GPX unavailable | Routes or source gap |
| --- | --- |
| Existing route-line review | Cahaba from Old Overton to Highway 280, Allagash from Churchill Dam to Umsaskis, and Saco from Route 160 to Brownfield. |
| River centerline crosses a mandatory carry | Big Fork from Highway 1 to Highway 6 South, Brule from Sauna Bath to Highway 61, and Pigeon from Old Highway 61. The available centerlines omit the overland portions. |
| Course, access, or line endpoints need reconciliation | Big Fork from Johnson to Big Falls East, South Fork Jump, Lower Yough, Blacklick Creek, Champlain Canal to Lock C5, and Penobscot from Winn to Greenbush. Some available lines stop short, use a different reach, or could not be verified against both endpoints. |
| Park access or loop boundary is insufficient | Charles City, Manchester, Kelly’s Whitewater Park, and Piney Point. A shared facility pin or a nearby line does not define the paddled course. |
| New York and New Jersey return trips need a complete track | Indian River, South Branch Black River, Piseco Outlet, Honeoye Creek, Cedar River Flow, Moose River, Genesee River, Sangerfield River, Miami River, West River, Oswego at Harrisville, and Millstone River. The available evidence did not establish a complete line from the launch to the intended turnaround and back. |
| Maine lake itineraries need a verified water route | Chamberlain, Chesuncook, Onawa, George, Webb, five Moosehead routes, and four Flagstaff routes. Launch locations alone cannot establish a shoreline itinerary. |

Retired or access-withheld route IDs remain excluded from the published catalog. A download for another reach can have different landings, carries, or hazards.
