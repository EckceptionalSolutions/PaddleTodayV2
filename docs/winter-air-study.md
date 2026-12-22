# Winter air observation trial

The snapshot worker compares the 120-minute warning rule with a 135-minute limit on the newest air temperature for 30 elapsed days. The first verified publication creates a private start marker, shared across deployments. Enrollment closes December 24, 2026 at 00:00 UTC. The end instant is excluded and there is no automatic promotion.

Only the newest station sample gets the extra 15 minutes, both when establishing a sustained thaw and when checking the station reading at scoring time. All internal gaps stay limited to two hours. The shadow assessment keeps the original gauge, forecast timestamp, freeze, notices, and water evidence. It uses the recorded worker scoring time. It cannot publish a warning or change a recommendation.

After snapshot readback, the worker writes one create-only file per generation in the private river-snapshots container. Files include the number of routes and a row for each possible-ice code, including reported ice and notices. The row includes the original warning context, station, air timestamp, age in milliseconds for air and flow, freeze timestamp, diagnostic checks and whether the comparison would display recent freeze. No new provider requests are needed. A failed write leaves a gap and logs a warning.

## Freeze-hour counting

Both arms count distinct UTC clock hours containing at least one valid air temperature at or below 32°F. The six-hour cutoff measures occupied hourly bins. A freeze from 08:51 through 14:15 UTC with readings in every clock hour occupies seven bins. Repeated reports in one hour count once. The 48-hour lookback and 24-hour warm period still move with the assessment time.

Earlier runs grouped samples by hours before each refresh. This made the same observations alternate between six and seven bins on the Llano. New private run files include `freezeHours` set to `utc`. The report labels older files `rolling`, shows each period under `byFreezeHours`, and skips the transition between methods. Review both periods separately alongside the overall totals. No start marker or existing record is rewritten.

## Analyze

Use a fresh folder and an Azure session with read access. Run from the repository root.

~~~powershell
$dir = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
az storage blob download-batch --account-name paddletoday --auth-mode login --source river-snapshots --destination $dir.FullName --pattern 'experiments/winter-air-202612/*.json' --only-show-errors --no-progress --output none
node --import tsx scripts/report-winter-air.ts (Join-Path $dir.FullName 'experiments/winter-air-202612')
~~~

Check the time range, last generation, snapshot count, gaps, missing station IDs and replay mismatches first. At the current cadence expect roughly 1,440 generations. Missing data can bias results.

- Active counts include only the generic and recent-freeze wordings. The comparison excludes reported ice, prior notices and ended windows.
- Each opportunity starts with a recent-freeze warning followed by an eligible observation for the same route within 45 minutes. Count a reversion only when it becomes generic. The first capture, an absent route, or a gap over 45 minutes breaks the sequence.
- Compare live and trial reversions and their own opportunity counts. An avoided immediate reversion may simply move to a later run. Grace-only counts include first appearances and repeated checks, so they are not a reversion count.
- Distinct delayed reports group avoided events by station ID and air reading timestamp across all routes. Separate the number of routes helped from the number of shared reports. Inspect freeze timestamps for independent weather episodes. Blocker counts can overlap.
- Check for multiple independent thaws and review the affected readings before considering any policy change. Keep all production rules in force.
