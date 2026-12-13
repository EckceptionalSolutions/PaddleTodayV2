// Local exports only. No default directory, storage configuration or provider.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { collectAlertCoverage } from '../src/lib/alert-coverage';
import { catalogRevision } from '../src/lib/catalog-coverage';
import { listRivers, listScoredRivers } from '../src/lib/rivers';

async function main() {
  const [directory, from, duration, observedAt] = process.argv.slice(2);
  if (!directory || !from?.endsWith('Z') || !observedAt?.endsWith('Z')) throw new Error('Invalid arguments');
  const report = await collectAlertCoverage({
    kind: 'local',
    async readJson<T>(name: string) {
      return JSON.parse(await readFile(resolve(directory, name), 'utf8')) as T;
    },
  }, {
    revision: catalogRevision(listRivers()), slugs: listScoredRivers().map(route => route.slug),
  }, Date.parse(from), Number(duration), Date.parse(observedAt));
  console.log(JSON.stringify(report, null, 2));
  // An empty or incomplete observation must not appear green.
  if (report.issues.length || !report.published || report.published !== report.checked ||
    Date.parse(observedAt) < Date.parse(from) + Number(duration) * 3_600_000) process.exitCode = 1;
}
main().catch(() => {
  console.error('Cannot audit local alert exports. Supply DIRECTORY UTC_HOUR_START HOURS UTC_OBSERVED_AT.');
  process.exitCode = 2;
});
