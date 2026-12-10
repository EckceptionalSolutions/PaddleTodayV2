# Winter rating coverage and impact

**49 of 1,393 scored reaches (3.5%) moved from Fair to No-go** in a replay of PaddleToday’s December 10, 2026 board, captured at 9:45 a.m. Central. Freezing trip-window air led 37 of these changes. Cold water at a reviewed station led 12. The replay reproduced the published rating on all 1,393 reaches before applying the winter rules. This is a single national morning snapshot.

| Rating | Published | Winter replay |
|---|---:|---:|
| Strong | 0 | 0 |
| Good | 16 | 16 |
| Fair | 514 | 465 |
| No-go | 863 | 912 |

For example, the Rio Grande trip from County Line to Embudo went from 54 (Fair) to 49 (No-go). Water at the Embudo gauge measured 34.16°F. Its daytime air forecast bottomed out at 37°F. The Lamoille trip from Cadyville to Waterman Brook went from 58 to 49 because at least one paddle-window hour was 32°F. Both are historical examples from the replay. [Route-by-route results](winter-conditions-2026-12-10.json)

## What the board could establish

| Input | Coverage |
|---|---:|
| Scored routes with same-generation detail | 1,393 / 1,393 |
| Fresh water readings before station review | 205 / 1,393 (14.7%) |
| Stale water readings | 3 / 1,393 |
| Missing water readings | 1,185 / 1,393 |
| Fresh readings matched to reviewed temperature stations | 21 reaches at 16 stations |
| Complete 10 a.m. to 4 p.m. local air coverage through take-out | 1,294 / 1,393 (92.9%) |
| Partial air coverage | 99 / 1,393 |

All 208 readings came from routes served by USGS. Of the 1,268 USGS routes, 1,060 lacked water temperature. All 125 Minnesota DNR routes lacked water temperature. The audit checked coordinates and named access points for the reviewed stations. The remaining 187 readings include three stale readings and require further station review. [Reviewed station matches](winter-temperature-stations.md)

Applying the temperature ceilings at every configured direct flow station would have moved **124** routes from Fair to No-go. That scenario holds each published score fixed and measures the proposed ceiling. The 49-route result uses the implemented scorer and reviewed matches. The gap shows the value of reviewing more stations.

The old snapshots stored eight forecast hours per route and generally lacked historical station freezes and gauge ice flags. The audit records those inputs as unavailable. Zero recorded flags cannot establish ice-free conditions. The updated provider paths preserve additional hourly coverage and ice evidence. The first reviewed notice list is empty. Neither replay nor data ingestion can verify a channel is clear.

## Repeat the comparison

1. Save the body from the public board endpoint. For every slug in its `rivers` array, save the corresponding route detail as `DETAILS/<slug>.json`. Use the original JSON bodies so timestamps retain their offsets. The public paths are `/api/rivers/summary.json` and `/api/rivers/<slug>.json`.
2. From the repo root run `npx tsx scripts/audit-winter-conditions.ts BOARD.json DETAILS REPORT.json`. The script compares both scorers at the board generation time, lists exclusions for missing or mismatched snapshots, and writes the full route table. The alternative direct-station scenario is reported separately.
3. To pilot, set `WINTER_CONDITIONS_ROUTES` to comma-separated route slugs in the snapshot worker and the serving API. The default leaves winter scoring off. A local replay can use `*` to exercise the entire scored catalog. The website and app read server ratings. The temperature-station allowlist still applies. [Rules and rollout plan](../winter-conditions-plan.md)
4. Start with a reviewed cold-water route, a warm Ichetucknee trip, and a Minnesota route without a water reading. Rebuild the snapshot and verify the generation on summary, detail, mobile, and weekend responses. Monitor new Fair/No-go transitions and missing inputs over a freeze and thaw before expanding. To end a pilot, remove its slugs from both configurations and regenerate the board. For a source outage, retain exclusions and show saved conditions until fresh observations return.

