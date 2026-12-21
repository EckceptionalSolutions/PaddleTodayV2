# Bergheim pilot review, December 20, 2026

Only [FM 3351 to Guadalupe River State Park](https://paddletoday.com/rivers/guadalupe-river-fm3351-state-park/) opts in. The private desk separately requires six public-route passes, an exact itinerary, documented commercial boarding, pickup, season and operating limits, fresh product checks, and independent approval. Keep outreach on hold. No contact is authorized.

## Evidence and interpretation

- [American Whitewater](https://www.americanwhitewater.org/content/River/view/river-detail/1811/main) describes a longer reach. The 7.79-mile line agrees with its 7.75-mile park access and [Bergheim's](https://bergheimcampground.com/) rounded eight-mile paddle. Keep the [public bridge](https://www.americanwhitewater.org/content/River/view/river-detail/point-of-interest/access/104701) and [right-bank landing](https://www.americanwhitewater.org/content/River/view/river-detail/point-of-interest/access/104705) pins. The [next TPWD trail](https://tpwd.texas.gov/boating/paddling-trails/hill-country/guadalupe-river/) starts about 600 m away. None establishes a shuttle pickup. Check [park capacity and closures](https://tpwd.texas.gov/state-parks/guadalupe-river). The tube trip ends at Edge Falls. Private banks constrain evacuation and possible carries.
- [Spring Branch 08167500](https://waterdata.usgs.gov/monitoring-location/USGS-08167500/) is downstream. Use the station identifier directly because the [regional guide](https://txrivers.org/discover-texas-rivers/guadalupe-river/) duplicates a Kerrville link. Keep the regional 100 / 300–1,200 / 5,000 cfs curve. Separately skip below 200 cfs based on [American Whitewater flow guidance](https://www.americanwhitewater.org/content/River/view/river-detail/1811/flow).
- [FM 474 08167200](https://waterdata.usgs.gov/monitoring-location/USGS-08167200/) only restricts. Apply the route's three-hour rise test and a Watch ceiling above 1,200 cfs. Skip at 5,000 cfs. Require same-station cfs observations under three hours old, within an hour of each other, matching primary observation and 24 hours of coverage without gaps over one hour. Missing evidence withholds positive calls. Preserve stricter restrictions.
- Reconstruct recovery from available seven-day histories. Following a flood, require both stations at or below 1,200 for three hours without a current rapid-rise warning. If the latest upstream exceedance still has no subsequent downstream exceedance, require a full day below that ceiling at both sites. A renewed rise can reimpose a hold. This conservative heuristic cannot predict travel time, missed peaks, hazards or operator limits.

## Matched comparison

Baseline eb01d8745. USGS continuous discharge 00060 in cfs, 2021-12-20 06:00Z through 2026-12-20 06:00Z exclusive. Sample exact quarter-hours without interpolation. Of 175,296 slots, 172,363 had both measurements and 2,933 lacked at least one. The live provider can have finer cadence. Values include provisional observations subject to revision.

Score 10:00 through 15:45 Central with primary observations now and 24 hours earlier, retaining missing upstream samples for the availability check. Hold weather constant at 75°F, water 70°F, 5 mph wind, 7 mph gust, no rain or storms. Compare primary-only scoring with the pilot at identical timestamps, using the trailing three-hour low and 24-hour change. These are controlled simulations, not public recommendations or verified incidents.

| Change | Quarter-hours | Distinct days |
| --- | ---: | ---: |
| Evaluated | 43,707 | 1,823 |
| Watch to Skip | 1,041 | 59 |
| Watch to unavailable | 37 | 3 |
| Paddle to Watch | 3 | 1 |
| Any change | 1,081 | 62 |
| Promotions | 0 | 0 |

Of 1,041 new Skips, 876 were below 200, eight were immediate upstream exceedances and 157 were recovery restrictions, including renewed rises. In the preferred range, 312 of 315 Paddle calls remained. Three became Watch on July 15, 2025 at 12:30, 12:45 and 13:00 CDT. Another 48 of 1,097 Watch calls became Skip and nine became unavailable. Day counts overlap. Results measure conservatism, not predictive accuracy.

| First upstream threshold crossing, CDT | Upstream / primary cfs | Primary threshold crossing, CDT |
| --- | --- | --- |
| 2024-07-24 00:15 | 5,260 / 463 | 09:45 |
| 2025-07-04 15:15 | 7,940 / 18.6 | 22:45 |
| 2026-06-15 06:00 | 6,260 / 113 | 13:30 |
| 2026-07-15 11:30 | 6,780 / 1,530 | 13:30 |

All four gaps stayed restricted. The July 2026 window also includes repeated crests on July 16 and 18. A first trial with only 24 hours of memory dropped the July 2025 hold at 1,660 cfs downstream. Keeping the available seven-day history held until July 8 at 21:15 CDT in this replay.

## Checks and rollback

Run npm run test:api, npm run test:workspaces and node --test scripts/partners/checks.mjs. The sensitivity sweep supplies benign upstream observations so the primary curve remains comparable. Check both card sizes, timestamps, station links, crossing warning and trip export. The desk refresh records the latest guard, observation, availability and reason. Check scheduled snapshot logs for USGS deferrals, site counts and missing observations. Review each unexpected restriction or missed rise before expanding scope.

Keep the desk on hold if publication or evidence fails. Withhold this reach if the guard fails. Preserve the flow restrictions when reverting display changes. For a full rollback revert the pilot squash commit, republish API, worker and web, refresh snapshots, verify the held status and recheck caches before restoring recommendations. Never remove a restriction to qualify a partner.
