# Winter conditions on PaddleToday

Proposed product and implementation plan · December 10, 2026

## The decision a paddler should see

A sunny 72°F afternoon with 48°F river water should read **“No-go · Water is 48°F.”** If ice blocks the take-out, lead with **“No-go · Ice blocks the take-out at [access name].”** Give the reason on the route card itself. On the detail page, show where the evidence came from, when it was observed, and which part of the trip it applies to.

Use PaddleToday’s existing ratings year-round for recreational paddlers. Apply the most restrictive applicable rule after calculating the normal trip score. Favorable flow, warm air, equipment preferences, or paddling experience cannot raise a trip above that limit.

| Evidence for this reach and trip window | Maximum rating | What the paddler sees |
|---|---|---|
| Current, verified ice obstruction in the channel or at a required put-in or take-out | No-go (49) | Name the obstruction and location. Link the report. |
| Representative water measurement below 60°F | No-go (49) | “Water is 48°F. A capsize carries a cold-shock risk.” |
| Air at or below 32°F during the assessed trip | No-go (49) | “Air is forecast to reach 31°F before take-out.” Use observed wording for a current measurement. |
| Representative water measurement from 60°F up to, but excluding, 65°F | Fair (74) | “Water is 62°F. Wear a life jacket and a wetsuit or drysuit appropriate for immersion.” |
| Current ice-affected gauge flag, or recent freezing weather with missing or stale water temperature | Fair (74) | “Possible ice. Check the channel and both access points before launch.” |
| None of these rules applies | Existing rating | Show any missing water measurement in the conditions detail. Keep the existing flow, weather, and readiness checks. |

Use unrounded measurements to select the rule. At a boundary, display enough precision or say “below 60°F” so the label explains the decision. Exactly 60°F enters the Fair band. Exactly 65°F removes the water-temperature cap. A separate hazard can always produce a lower rating. An existing publication hold or withheld outlook continues to take precedence over displaying a numeric score.

**Basis for the cutoffs.** NWS describes severe cold shock at water temperatures of 50–60°F and warns that warm air can obscure the risk. The ACA recommends immersion protection below 65°F. PaddleToday would adopt the 60°F No-go cutoff and 32°F air cutoff as product judgments for its audience. A reading above either cutoff is only one input to the trip decision. [NWS cold-water guidance](https://www.weather.gov/safety/coldwater) · [ACA Paddle Safe, Paddle Smart, p. 44](https://www.americancanoe.org/resource/resmgr/sei-educational_resources/Paddle_Safe_-_Paddle_Smart.pdf#page=44)

## Evidence and expiry

| Input | First-release handling |
|---|---|
| Water temperature | Use the timestamp of the water measurement itself. Start with a proposed maximum age of 24 hours, inclusive, and review actual station coverage before release. Accept a station on the reach or one explicitly reviewed as representative for temperature. A flow proxy across a dam, tributary, or spring needs separate temperature review. Normalize units once and reject blanks, provider missing-value codes, invalid times, and invalid values. |
| Confirmed obstruction | Start with a small reviewed list of notices from route managers, park authorities, or a local operator whose dated, firsthand report identifies the obstruction. Record source link, observed or effective time, affected reach or access ID, and end or review time. Match the selected itinerary, including another route sharing that access. A report about one landing applies only to trips that require it. |
| Clearing a report | A reviewer records a reopening, correction, or superseding report with its source. An official closure stays active for its stated term, including “until reopened.” Recheck an undated-end firsthand observation within 24 hours. An overdue observation becomes “Ice previously reported · verify access,” capped at Fair and excluded from recommendations pending review. The latest warm forecast cannot clear a closure. |
| Possible ice | Accept an ice qualifier only after verifying its meaning for that provider, parameter, and observation time. An ice-affected flow reading can also weaken confidence in flow. For the weather fallback, pilot one simple definition of recent freezing, at least one valid local air observation at or below 32°F in the preceding 48 hours. Apply this fallback when representative water data is missing or stale. A gap in weather history means “unknown.” |
| Missing evidence | Preserve each available fact independently. A forecast of freezing air during the trip can decide No-go even if water is unknown. A current cold-water measurement can decide it when weather is missing. Keep an expired cold reading visible with its time. If the last recent reading was below 65°F and has gone stale, cap at Fair and suppress positive recommendations pending a refresh for up to seven days from measurement. After that, show water temperature unknown and apply any remaining ice, freeze, and data-quality rules. |

The 24-hour, 48-hour, and seven-day intervals are proposed operating defaults. Check their effects on intermittent gauges and spring thaw during the pilot. For v1, use the existing provider fetches, cached observations, and reviewed notices. A national ice-detection feed, a public reporting system, and an expert-mode override are outside the initial release.

## Today, planned trips, and forecasts

- **A trip with a start time and duration** uses the route’s time zone and every hourly interval overlapping launch through take-out. An hour at 32°F anywhere in that interval triggers No-go. Re-evaluate after a date, duration, or access change.
- **A route card without a departure time** needs a stated window. Start with 10 a.m. to 4 p.m. route-local time as the proposed daytime assumption. For Today, use the remaining part of that window. After it ends, show that today’s window has passed and point to the next outlook. A freezing overnight low can support a possible-ice warning when water is unknown. It cannot by itself make an above-freezing afternoon a freezing-air No-go.
- **Tomorrow and Weekend** use forecast hours for each local day. If any covered trip hour is freezing, that evidence suffices for No-go. If hourly coverage is incomplete and no covered hour establishes No-go, withhold a positive window recommendation. For a mixed weekend, identify the affected day. If the interface can only show one weekend rating, withhold the combined recommendation and explain the difference.
- **Water and ice in a future outlook** retain their observation dates. Apply the measured-water band only when the trip window ends within the reading’s freshness limit. Beyond it, a recent cold reading can cap the outlook at Fair under the seven-day rule, with “Last measured 48°F on Thursday. Recheck before Saturday.” Apply a closure whose effective period overlaps the trip. Evaluate other ice reports by their review horizon. Never project thaw from a warm afternoon.

## Implementation sequence

| Step | Work | Completion check |
|---|---|---|
| 1. Measure coverage | Inventory scored reaches by provider and temperature-station suitability. Count fresh, stale, absent, and rejected water readings, available hourly trip coverage, and stations with usable ice flags. Include Minnesota freeze/thaw, a cold summer tailwater, a warm winter reach, and a route with no water sensor. | A baseline shows how often each rule can actually run and which reaches rely on the fallback. Report denominators and the share of scored routes moving from Good/Strong to Fair/No-go. |
| 2. Prepare evidence | Extend existing adapters to preserve validated water readings, timestamps, station identity, and applicable ice flags even when flow is unavailable. Compute trip-window air minima and coverage before providers discard hourly detail. Use a small reviewed route/access notice file with effective and review dates. | Both weather-provider paths and gauge failure paths return explicit missing values. Summary-board requests reuse cached inputs without adding one upstream call per route. |
| 3. Apply the rules once | Add one server-side assessment shared by today, selected trips, and outlooks. Return the cap, primary reason, supporting evidence, window, and next expiry. Pass it through the regular and missing-gauge scoring paths. Apply the cap to the final score and forecast range. Preserve stricter flow limits, unavailable outlooks, and planning-only routes. | Summary, detail, readiness, forecast, and trip-planning responses agree for identical evidence and times. While an official closure is active, all routes using its blocked access are ineligible for a positive recommendation. |
| 4. Show the decision everywhere | Use the server result on website and installed app cards, route detail, Saved, Explore, Weekend, trip planner, embeds, and alerts. Lead with the deciding hazard. Keep affected routes searchable and saved. Exclude No-go and unresolved-ice routes from suggested outings and favorable alerts. Fair cold-water detail carries the gear guidance. | If every candidate is blocked, the planner says so. It cannot promote the least-bad No-go. A ranking, cached card, push notification, or AI-generated summary cannot contradict the evidence for the same window. |
| 5. Release and observe | Compare candidate and existing scores on the same inputs before exposure. Exercise freeze, thaw, a healthy summer route, and a source outage using recorded or labeled synthetic inputs. Pilot on representative reaches, then expand once cross-surface checks pass. | Track missing-water rates, cap reasons, overdue notices, unexplained score changes, and contradictory recommendations. Recheck through a freeze/thaw transition. If a provider or cache is wrong, withhold affected positive recommendations while correcting and rebuilding them. |

**Where the work belongs.** The current scorer caps water below 45°F at 74 and air below 35°F at 70. It has separate paths for missing flow and forecast caps. The primary USGS reader requests water temperature and records its timestamp, while supplementary gauge context already handles ice qualifiers. The NWS adapter reduces hourly periods into forecast windows. Extend those paths and the shared API contract before adding client presentation. [Scoring](../src/lib/scoring.ts) · [USGS reader](../src/lib/usgs.ts) · [Supplementary gauge context](../src/lib/usgs-gauge-context.ts) · [Weather](../src/lib/weather.ts) · [NWS forecast windows](../src/lib/nws.ts) · [API contract](../packages/api-contract/src/index.ts)

**Existing clients and offline use.** Deliver the capped numeric score, existing rating, and plain-language explanation in fields older clients already read. Add structured winter evidence for updated clients. Version or invalidate stored snapshots and board caches when the policy changes. Bound freshness by the earliest relevant input expiry. On reconnect, replace the old result as one unit. Offline, label the last check time and withhold current recommendation language after expiry. Verify the shipping mobile build against the updated API as well as the updated app. [Snapshot reconstruction](../src/lib/river-snapshots.ts) · [Mobile cached snapshots](../apps/mobile/src/lib/cached-snapshot.ts) · [Alert policy](../src/lib/alert-policy.ts)

## Acceptance cases

| Scenario | Expected outcome |
|---|---|
| Air 72°F, water 48°F, ideal flow, sunny April afternoon | No-go. Cold water leads the card. No positive recommendation or favorable alert. |
| Water 59.9°F / 60°F / 64.9°F / 65°F, all other conditions favorable | No-go / Fair / Fair / ordinary scoring. Public wording remains consistent after rounding. |
| Warm water, 32°F during the selected trip, then 33°F throughout a later trip | First trip No-go for freezing air. The later trip has no freezing-air cap. |
| Overnight 27°F, afternoon 49°F, fresh water 67°F, no ice reports | No freezing-air or water cap on the afternoon trip. With water unknown, the recent freeze instead produces a possible-ice Fair cap. |
| Confirmed ice at the take-out, water 66°F upstream | No-go on every itinerary using that take-out. A separate itinerary avoiding the obstruction can be assessed on its own evidence. |
| Ice-affected station or previously reported ice awaiting review | At most Fair and excluded from recommendations. “Possible ice” or “Ice previously reported” accurately describes the evidence. |
| Current flow, stale water, unknown air, or empty/sentinel temperature | No false measurement. A recent stale cold observation triggers the recheck rule. A confirmed closure still appears if scoring is withheld. |
| Friday measurement 48°F, Sunday forecast 65°F air | Sunday cites Friday’s reading and requires a recheck. It makes no claim about Sunday’s water temperature. |
| Forecast misses a trip hour, or Saturday freezes and Sunday is mild | No positive recommendation for the incomplete window. A known freezing hour still triggers No-go. Weekend copy identifies the affected day. |
| Planning-only route, warm winter route, flood during a thaw | Planning-only retains that status. The warm route receives ordinary scoring. Flood danger still controls the flooded route after thaw. |
| Cached Good score followed by an ice notice, expiry, or reopening | Connected surfaces refresh together. Offline surfaces date the saved observation. Reopening clears only the obstruction and triggers a fresh evaluation of all other conditions. |

Run targeted adapter, scoring, forecast, contract, and cache tests, then the existing scoring-sensitivity and API suites. Review proposed baseline changes before accepting them. Verify a website journey and an installed-app journey from discovery through trip detail, including a changed trip time, a blocked take-out, a stale offline card, and a planner search with zero eligible routes.
