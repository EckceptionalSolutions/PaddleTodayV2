// Offline only. Read independently captured, immutable local files, never
// the configured live alert store. Refreshes must include capture metadata.
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { isAlertsStore, isAlertEventsStore } from '../src/lib/alerts';
import { audienceProof, exportThresholdRoster, isThresholdEvidenceId, thresholdRefresh } from '../src/lib/alert-audience';
import { contains } from './lib/notification-files';

type Revisions = Record<'alerts' | 'events', string>;
type RefreshInput = { generated: number; startedAt: number; finishedAt: number; before: Revisions; after: Revisions };

async function main() {
  const [mode, input, stamp, output, keyFile, ...extra] = process.argv.slice(2);
  const generated = Number(stamp);
  if (!input || !output || extra.length || !/^\d+$/.test(stamp) || !Number.isSafeInteger(generated) ||
      !['--roster', '--proof', '--refresh'].includes(mode) || (mode !== '--roster') !== Boolean(keyFile)) throw Error('Arguments');
  const [source, stage, audit] = await Promise.all([realpath(input), realpath(dirname(output)), keyFile && realpath(keyFile)]);
  if (mode === '--refresh' && (contains(source, stage) || contains(stage, source) ||
      contains(source, audit) || contains(stage, audit))) throw Error('Separate private directories required');

  async function read<T = unknown>(name: string): Promise<T> {
    const path = await realpath(join(source, name));
    if (!contains(source, path)) throw Error('Invalid input path');
    return JSON.parse(await readFile(path, 'utf8'));
  }
  const [alerts, events] = await Promise.all([read('alerts.json'), read('events.json')]);
  if (!isAlertsStore(alerts) || !isAlertEventsStore(events)) throw Error('Invalid private export');
  const key = audit ? await readFile(audit) : undefined;
  const rows = mode === '--refresh' ? exportThresholdRoster(generated, alerts.alerts, events.events, key)
    : exportThresholdRoster(generated, alerts.alerts, events.events);
  if (rows.some(row => !isThresholdEvidenceId(row.id))) throw Error('Invalid subscription');

  let result: unknown;
  if (mode === '--refresh' && key) {
    const copy = await read<RefreshInput>('refresh.json');
    if (copy.generated !== generated || copy.finishedAt > Date.now() ||
        !(['alerts', 'events'] as const).every(s => typeof copy.before[s] === 'string' &&
          copy.before[s].trim() && copy.before[s] === copy.after[s])) throw Error('Invalid refresh');
    // Validate all rows before signing, including inactive subscriptions and
    // unmatched events that do not survive the privacy projection.
    const invalid = (value: string | null | undefined) => value != null &&
      !(Date.parse(value) >= 0 && Date.parse(value) <= copy.finishedAt);
    if (alerts.alerts.some(a => [a.createdAt, a.updatedAt, a.lastEvaluatedAt, a.lastTriggeredAt, a.belowSince,
      a.decisionGeneration, a.attempt?.generatedAt, a.attempt?.reservedAt].some(invalid)) ||
        events.events.some(e => invalid(e.sentAt) || invalid(e.deliveryUpdatedAt))) throw Error('Inconsistent refresh');
    result = thresholdRefresh({ generated, startedAt: copy.startedAt, observedAt: copy.finishedAt, members: rows }, key);
  } else {
    result = key ? audienceProof(generated, rows, key) : rows;
  }
  // Never overwrite a prior capture, an input file or a private key.
  await writeFile(join(stage, basename(output)), JSON.stringify(result), { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ generated, recipients: rows.length, mode }));
}

main().catch(() => {
  console.error('Cannot prepare threshold evidence. Check the export pair, generation and unused output path.');
  process.exitCode = 2;
});
