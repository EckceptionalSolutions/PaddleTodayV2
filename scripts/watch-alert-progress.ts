import { readFile, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { LocalReader } from '../src/lib/alert-publication';
import { contains, readPins } from './lib/notification-files';
import { watchAlertProgress } from './lib/notification-watchdog';

function reader(root: string): LocalReader {
  return {
    kind: 'local',
    async readJson<T>(name: string) {
      const path = join(root, name);
      try {
        if (await realpath(path) !== path) throw Error();
        const value = JSON.parse(await readFile(path, 'utf8'));
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error();
        return value as T;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
  };
}

async function main() {
  const [source, evidence, hour, hours, pinsFile, ...extra] = process.argv.slice(2);
  const start = Date.parse(hour);
  if (extra.length || !source || !evidence || !pinsFile || !/^[1-9]\d{0,2}$/.test(hours) ||
      !Number.isFinite(start) || new Date(start).toISOString() !== hour.replace(/:00Z$/, ':00.000Z')) throw Error();
  const [input, output] = await Promise.all([realpath(source), realpath(evidence)]);
  if (contains(input, output) || contains(output, input) ||
      !(await stat(input)).isDirectory() || !(await stat(output)).isDirectory()) throw Error();
  const pins = await readPins(pinsFile, [input, output]);
  const report = await watchAlertProgress(reader(input), reader(output), start, Number(hours), Date.now(), pins);
  console.log(JSON.stringify(report));
  if (report.problems.length || !report.due) process.exitCode = 1;
}
main().catch(() => {
  console.error('Cannot inspect progress. Check the separate local directories, UTC start hour, window length and public pins.');
  process.exitCode = 2;
});
