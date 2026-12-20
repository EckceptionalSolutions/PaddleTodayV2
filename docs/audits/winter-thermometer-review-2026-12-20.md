# December 20, 2026 winter thermometer review

**Keep all nine assignments inactive.** Two departures pass the geographic screen for their existing direct station. Four more have a credible position for a separately sourced thermometer. Three need access or station validation. No water reading in this review authorizes a change to the winter exclusion, cold-water preference, flow gauge or score.

## Route decisions

Distances along the river use [USGS NLDI flowlines](https://waterdata.usgs.gov/blog/nldi-intro/) and the mapped route endpoints. Straight-line distances are labeled separately. The [National Park Service float guide](https://www.nps.gov/chat/planyourvisit/floattimes.htm) gives the Chattahoochee access sequence. A gauge represents conditions at its location only.

| Route | Proposed thermometer | Finding and decision |
|---|---|---|
| Medlock Bridge to Jones Bridge | [USGS 02335000](https://waterdata.usgs.gov/monitoring-location/USGS-02335000/) | Direct match. The station projects 207 m below the launch, 4,641 m before the landing and 22 m off the flowline. Suitable for launch context. |
| Medlock Bridge to Garrard Landing | [USGS 02335000](https://waterdata.usgs.gov/monitoring-location/USGS-02335000/) | Direct match at the same launch, 8,737 m before the landing. Compare with the landing station before relying on this reading for the full trip. |
| Abbotts Bridge to Medlock Bridge | [USGS 02335000](https://waterdata.usgs.gov/monitoring-location/USGS-02335000/) | Hold. The same thermometer is 207 m downstream of this landing. Verify the takeout location and check for intervening inflows. |
| Jones Bridge to Chattahoochee River Park | [USGS 02335450](https://waterdata.usgs.gov/monitoring-location/USGS-02335450/) | Separate source candidate. It is 11,568 m below the launch and 7,812 m before the landing. Keep the original flow gauge. Resolve disagreement among the four in-reach thermometers before using one to represent the trip. |
| Powers Island to Paces Mill | [USGS 02335880](https://waterdata.usgs.gov/monitoring-location/USGS-02335880/) | Hold. About 71 m downstream of the mapped launch. Check the two Powers Island access pins and the channel used at launch. |
| Johnson Ferry to Powers Island | [USGS 02335880](https://waterdata.usgs.gov/monitoring-location/USGS-02335880/) | Hold. The thermometer projects 167 m downstream of this route's different landing pin, about 249 m straight-line. The other route's proximity does not establish this match. |
| Brushy Creek, Chisholm Trail Crossing Park to Red Bud Lane | [USGS 08105891](https://waterdata.usgs.gov/monitoring-location/USGS-08105891/) | Separate source candidate. Approximately 39 m before the landing, 7 m off the flowline and 37 m straight-line from the landing. Keep flow at 08105888. |
| Llano, Martin / Simonsville Crossing to Keller’s Landing | [LCRA 2431](https://hydromet.lcra.org/Charts/?agency=LCRA&siteNumber=2431&siteType=wtemp) | Separate endpoint candidate. About 96 m straight-line from the US-87 takeout. Keep flow at 08151500. Confirm the bank and channel before enabling. |
| Llano, Keller’s Landing to Castell Crossing | [LCRA 2431](https://hydromet.lcra.org/Charts/?agency=LCRA&siteNumber=2431&siteType=wtemp) | Separate endpoint candidate at the same launch. Keep flow at 08150700. Verify that a launch reading is representative downstream. |

The two direct matches are the only ones that could use the existing reviewed-station mechanism. Adding them would change opt-in eligibility in the replay. Leave the [active assignments](../../src/data/winter-evidence.ts) unchanged.

## Measurement checks

I checked [USGS continuous observations](https://api.waterdata.usgs.gov/docs/ogcapi/) from December 6 to December 20, ending at 16:15 UTC, using water parameter 00010 and matching simultaneous timestamps. Each of the seven USGS series checked had one series identifier, Celsius units, 1,344 or 1,345 samples and no flagged values. The data can be revised. The first four stations below cover the candidate assignments. Three additional stations provide comparisons.

| Gauge | Observed range °F | Largest reporting gap |
|---|---:|---:|
| 02335000 | 49.3–59.5 | 15 min |
| 02335450 | 47.8–60.6 | 16 min |
| 02335880 | 46.4–62.4 | 15 min |
| 08105891 | 56.7–74.1 | 15 min |
| LCRA 2431 | 51.4–63.4 | About 5 hours |

- At the Medlock launch and [Garrard landing station](https://waterdata.usgs.gov/monitoring-location/USGS-02335353/), the mean absolute difference was 0.96°F, peaking at 3.06°F. The readings fell on opposite sides of 60°F at 14 of 1,345 matching timestamps.
- On the Jones Bridge reach, 02335353, [02335400](https://waterdata.usgs.gov/monitoring-location/USGS-02335400/), [02335405](https://waterdata.usgs.gov/monitoring-location/USGS-02335405/) and 02335450 had 1,344 common timestamps. The largest spread was 3.42°F. The four readings straddled 60°F at 14 timestamps.
- The Llano series is WTEMP in Fahrenheit. Its 1,318 readings included a roughly five-hour gap. Use the observation timestamp and handle gaps independently from discharge. The station directory also has an air temperature field that must never be used for this purpose.

## Warning and scoring checks

The evidence changes only the message. A current blocking notice names the location. A recent gauge ice report takes precedence over weather. Earlier unresolved notices and official closures retain their own language and restrictions.

The recent-freeze wording requires a mild freeze in a 48-hour station history, at least 24 hours of air at or above 40°F, a current reading and complete remaining trip forecast at or above 40°F, and positive discharge changing by at most 25% over a day. A mild freeze here means a low of at least 28°F and at most six hourly bins at or below 32°F. Gaps over two hours disqualify the history. Missing flow, unreliable water evidence or incomplete coverage retains the more cautious message. The offline model is not a live input.

Replaying the 144 possible-ice routes from the 16:15:47 UTC detail snapshot changed seven messages on the Guadalupe, Brazos and Colorado in Texas. Comparing the same code and inputs with and without thaw evidence kept all scores, ratings, readiness states, warning codes, caps, expirations and both recommendation choices unchanged. There were 113 Skip and 31 Watch calls. No route qualified for suggestions under either preference.

Separately, simulating acceptance of all nine proposed thermometers replaced nine possible-ice warnings with water warnings. Four scores fell by two points and six Watch routes became eligible with cold-water opt-in. This is why the geographic review and production enrollment are separate decisions.
