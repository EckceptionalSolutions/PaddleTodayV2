// Offline only. Source is an independently captured, immutable pair of
// alert and event files. This command never reads a configured live store.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isAlertsStore, isAlertEventsStore } from '../src/lib/alerts';
import { audienceProof, exportThresholdRoster, isThresholdEvidenceId } from '../src/lib/alert-audience';

async function main() {
  const [mode, source, stamp, output, keyFile, ...extra] = process.argv.slice(2);
  const generated = Number(stamp);
  if (!source || !output || extra.length || !/^\d+$/.test(stamp) || !Number.isSafeInteger(generated) ||
      !['--roster', '--proof'].includes(mode) || (mode === '--proof') !== Boolean(keyFile)) throw Error('Arguments');
  const read = async (name: string): Promise<unknown> => JSON.parse(await readFile(join(source, name), 'utf8'));
  const [alerts, events] = await Promise.all([read('alerts.json'), read('events.json')]);
  if (!isAlertsStore(alerts) || !isAlertEventsStore(events)) throw Error('Invalid private export');
  const rows = exportThresholdRoster(generated, alerts.alerts, events.events);
  if (rows.some(row => !isThresholdEvidenceId(row.id))) throw Error('Invalid subscription');
  const result = keyFile ? audienceProof(generated, rows, await readFile(keyFile)) : rows;
  // Never overwrite a prior capture, an input file or a private key.
  await writeFile(output, JSON.stringify(result), { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ generated, recipients: rows.length, mode }));
}

main().catch(() => {
  console.error('Cannot prepare threshold evidence. Check the export pair, generation and unused output path.');
  process.exitCode = 2;
});
