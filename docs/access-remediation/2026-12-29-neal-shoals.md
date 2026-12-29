# Neal Shoals Dam, South Carolina, 29 December 2026

A successful GPX request for Neal Shoals to Strother prompted a check of every
Broad River line near the dam. All seven downloads below returned HTTP 200
on the deployed API at e10b7cba. Each had a single track segment.

| Start | Finish | What the saved line does |
| --- | --- | --- |
| Broad River Landing | Neal Shoals | Continues through the dam and up a tributary instead of ending above the dam. |
| Broad River Landing | Sandy, Shelton or Strother | Crosses the dam without a mapped exit or relaunch. The Sandy line jumps from 34.666334, -81.448215 to 34.664784, -81.447478. |
| Neal Shoals | Sandy, Shelton or Strother | Starts inland at 34.664586, -81.444394 and follows a side drainage to the river near 34.663425, -81.446608. The 398-foot offset from the access marker passes the distance check. |

The four Lockhart lines to Neal Shoals, Sandy, Shelton and Strother already
failed GPX checks, but still showed the same dam crossing on maps. Four
retired Daltons routes also had old static files with that crossing. The
review removes these traces from maps, rejects cached geometry in updated
clients and leaves empty route assets at old URLs. Existing access, scoring
and Lockhart restrictions remain in force.

The [Upper Broad River Blueway map, page 2](https://www.upstateforever.org/files/files/UpperBroadBluewayMap.pdf#page=2)
describes a 500-foot walk from parking at the end of Shoals Road. The
[Forest Service map](https://www.fs.usda.gov/media/231964) and
[Paddle SC access records](https://www.gopaddlesc.com/docs/kml/PaddlePoints116.kml)
provide site context. Compare the [dam and downstream channel](https://www.arcgis.com/apps/mapviewer/index.html?center=-81.4479,34.6654&level=18&basemap=satellite)
with the old tracks. The parking marker alone cannot establish a safe line.

Restore each reach only after verifying the complete channel and relevant
landings. Confirm the take-out above the barrier for arrivals and the legal
walk and water entry below the dam for departures. Through trips need both
ends and a verified carry, with paddling and walking distinguished. Recheck
the generated map and GPX, including direct URLs and saved access pairs.
