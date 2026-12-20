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
  const counts = { snapshots: 0, gaps: 0, active: 0, missingStation: 0, replayMismatch: 0,
    recent: 0, graceOnly: 0, liveOpportunities: 0, liveReversions: 0, avoided: 0,
    trialOpportunities: 0, trialReversions: 0 };
  for (const run of runs) {
    const at = Date.parse(run.generatedAt);
    if (!(at >= start && at < end)) continue;
    const elapsed = previous && at - Date.parse(previous.generatedAt);
    if (elapsed != null && elapsed <= 0) throw Error('Expected unique snapshots in chronological order');
    const gap = elapsed != null && elapsed > 45 * 60_000;
    if (gap) counts.gaps++;
    const prior = new Map((gap ? [] : previous?.checks ?? []).map(c => [c.slug, c]));
    counts.snapshots++;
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
        counts.trialOpportunities++;
        if (!row.grace) counts.trialReversions++;
      }
      if (last.context !== 'recent-freeze') continue;
      counts.liveOpportunities++;
      if (row.context !== 'possible-ice') continue;
      counts.liveReversions++;
      for (const reason of row.blockers) causes[reason] = (causes[reason] ?? 0) + 1;
      if (row.grace) {
        counts.avoided++;
        routes.add(row.slug);
        if (row.station) {
          stations.add(row.station);
          incidents.add(row.station + '/' + row.airAt);
        }
      }
      reversions.push({ at: run.generatedAt, previous: previous?.generatedAt, ...row });
    }
    previous = run;
  }
  return { start: new Date(start).toISOString(), endExclusive: new Date(end).toISOString(),
    last: previous?.generatedAt, ...counts, routesHelped: routes.size, stationsHelped: stations.size,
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
