// Local exports only. No default directory, storage configuration or provider.
import { contains, readPins } from './lib/notification-files';
import { readFile, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { collectCombinedCoverage } from '../src/lib/area-shadow';
import { collectAlertCoverage } from '../src/lib/alert-coverage';
import { alertCatalog } from '../src/lib/alert-publication';
import { listRivers } from '../src/lib/rivers';

async function main() {
  const [directory, from, duration, observedAt, option, keyFile, pinsFile, ...extra] = process.argv.slice(2);
  if (!directory || !from?.endsWith('Z') || !observedAt?.endsWith('Z')) throw new Error('Invalid arguments');
  if (extra.length || (pinsFile !== undefined && option !== '--include-area') || (option !== undefined && (!['--include-area', '--threshold-only'].includes(option) || !keyFile))) {
    throw new Error('Invalid area audit arguments');
  }
  const reader = {
    kind: 'local' as const,
    async readJson<T>(name: string) {
      return JSON.parse(await readFile(resolve(directory, name), 'utf8')) as T;
    },
  };
  const args = [reader, alertCatalog(listRivers()), Date.parse(from), Number(duration), Date.parse(observedAt)] as const;
  const key = keyFile ? await readFile(keyFile) : undefined;
  if (key && key.length !== 32) throw new Error('Invalid evidence key');
  if (option === '--include-area' && key) {
    const root = await realpath(directory);
    const pins = pinsFile ? await readPins(pinsFile, [root]) : undefined;
    if (pins && contains(root, await realpath(keyFile))) throw Error('External key required');
    const result = await collectCombinedCoverage(...args, key, pins);
    console.log(JSON.stringify(result, null, 2));
    if (!pins || !result.published || result.captures !== result.published || result.threshold.issues.length || result.issues.length ||
      result.combined.checked !== result.published || result.combined.timelyPercent === null ||
      result.combined.timelyPercent < 99 || args[4] < args[2] + args[3] * 3_600_000 + 420_000) process.exitCode = 1;
    return;
  }
  const report = await collectAlertCoverage(...args, key);
  console.log(JSON.stringify(report, null, 2));
  // Legacy exports remain readable for diagnostics. Only signed evidence can pass.
  if (!key || report.issues.length || !report.published || report.published !== report.checked ||
    Date.parse(observedAt) < Date.parse(from) + Number(duration) * 3_600_000) process.exitCode = 1;
}
main().catch(() => {
  console.error('Cannot audit local alert exports. Supply DIRECTORY UTC_HOUR_START HOURS UTC_OBSERVED_AT [--include-area KEY_FILE PINS_FILE | --threshold-only KEY_FILE].');
  process.exitCode = 2;
});
