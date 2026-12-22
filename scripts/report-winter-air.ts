import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AirRun } from '../src/lib/winter-air-study';

export function summarizeAirStudy(start: number, runs: Iterable<AirRun>) {
  const end = start + 30 * 86_400_000;
  let previous: AirRun | undefined;
  const stations = new Set<string>();
  const routes = new Set<string>();
  const incidents = new Set<string>();
  const reversions: object[] = [];
  const causes: Record<string, number> = {};
  const period = () => ({ snapshots: 0, liveOpportunities: 0, liveReversions: 0,
    trialOpportunities: 0, trialReversions: 0, avoided: 0 });
  const byFreezeHours = { rolling: period(), utc: period() };
  const counts = { gaps: 0, active: 0, missingStation: 0, replayMismatch: 0,
    recent: 0, graceOnly: 0 };
  for (const run of runs) {
    const at = Date.parse(run.generatedAt);
    if (!(at >= start && at < end)) continue;
    const elapsed = previous && at - Date.parse(previous.generatedAt);
    if (elapsed != null && elapsed <= 0) throw Error('Expected unique snapshots in chronological order');
    const gap = elapsed != null && elapsed > 45 * 60_000;
    if (gap) counts.gaps++;
    // A deployment can change the message independently of air age.
    const reset = gap || previous?.freezeHours !== run.freezeHours;
    const prior = new Map((reset ? [] : previous?.checks ?? []).map(c => [c.slug, c]));
    const segment = byFreezeHours[run.freezeHours ?? 'rolling'];
    segment.snapshots++;
    for (const row of run.checks) {
      if (row.context !== 'possible-ice' && row.context !== 'recent-freeze') continue;
      counts.active++;
      if (!row.station) counts.missingStation++;
      if (row.blockers.includes('replay-mismatch')) counts.replayMismatch++;
      if (row.context === 'recent-freeze') counts.recent++;
      else if (row.grace) counts.graceOnly++;
      const last = prior.get(row.slug);
      if (!last) continue;
      if (last.grace) {
        segment.trialOpportunities++;
        if (!row.grace) segment.trialReversions++;
      }
      if (last.context !== 'recent-freeze') continue;
      segment.liveOpportunities++;
      if (row.context !== 'possible-ice') continue;
      segment.liveReversions++;
      for (const reason of row.blockers) causes[reason] = (causes[reason] ?? 0) + 1;
      if (row.grace) {
        segment.avoided++;
        routes.add(row.slug);
        if (row.station) {
          stations.add(row.station);
          incidents.add(row.station + '/' + row.airAt);
        }
      }
      reversions.push({ at: run.generatedAt, previous: previous?.generatedAt, freezeHours: run.freezeHours ?? 'rolling', ...row });
    }
    previous = run;
  }
  const totals = period();
  for (const key of Object.keys(totals) as (keyof typeof totals)[]) {
    totals[key] = byFreezeHours.rolling[key] + byFreezeHours.utc[key];
  }
  return { start: new Date(start).toISOString(), endExclusive: new Date(end).toISOString(),
    last: previous?.generatedAt, ...totals, ...counts, byFreezeHours, routesHelped: routes.size, stationsHelped: stations.size,
    distinctDelayedReports: incidents.size, causes, reversions };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  if (!dir) throw Error('Pass the directory containing start.json and the downloaded run files');
  const read = (name: string) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
  function* runs() {
    for (const file of readdirSync(dir).filter(name => /^\d{13}\.json$/.test(name)).sort()) yield read(file);
  }
  console.log(JSON.stringify(summarizeAirStudy(read('start.json'), runs()), null, 2));
}
