import { followPublications } from './lib/follow-publications';
import { grace, publicationConsumer, replayHint } from './lib/notification-consumer';
import { contains, readPins } from './lib/notification-files';
import { mkdir, readFile, realpath, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { observeNotificationGeneration } from '../src/lib/alert-open-observer';
import { recordPublicationHour } from '../src/lib/alert-generation-owner';
import { alertCatalog } from '../src/lib/alert-publication';
import { createJsonStorage } from '../src/lib/blob-storage';
import { routeInventory } from '../src/data/rivers';
import { listRivers } from '../src/lib/rivers';

const local = (localDirectory: string) => createJsonStorage({
  localDirectory, label: 'local observation', space: 0,
  validate: value => value !== null && typeof value === 'object',
});

function utcHour(value: string) {
  const time = Date.parse(value);
  if (!Number.isFinite(time) || time % 3_600_000 || new Date(time).toISOString() !== value.replace(/:00Z$/, ':00.000Z')) {
    throw new Error('Expected UTC hour');
  }
  return time / 3_600_000;
}

// The local JSON store serializes within a process only. All commands
// must take the same lock before reading the archives or writing samples.
async function withOwner<T>(evidence: string, run: () => Promise<T>) {
  const lock = join(evidence, '.observe-generation.lock');
  try {
    await mkdir(lock);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    console.error('Observation lock present. Check the owner before retrying.');
    process.exitCode = 3;
    return;
  }
  try {
    return await run();
  } finally {
    await rmdir(lock);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args[0] === '--drain' || args[0] === '--follow' ? args.shift() : undefined;
  const [source, target, slot, generated, keyFile, pinsFile, ...extra] = args;
  if (!mode && source === '--history') {
    if (!target || !slot || !generated || keyFile !== undefined) throw Error('Arguments');
    const evidence = await realpath(target);
    const start = utcHour(slot);
    const hour = utcHour(generated);
    return withOwner(evidence, async () => {
      const result = await recordPublicationHour(local(evidence), alertCatalog(listRivers()), hour, Date.now, start);
      const { routes, recordedAt } = result;
      const timely = recordedAt < (hour + 1) * 3_600_000;
      console.log(JSON.stringify({ hour, routes, recordedAt, timely }));
      if (!timely) process.exitCode = 1;
    });
  }
  if (!source || !target || !keyFile || extra.length || !/^\d+$/.test(generated) ||
      (mode ? !pinsFile : !/^\d+$/.test(slot))) {
    throw new Error('Arguments');
  }
  const [input, evidence, keyPath] = await Promise.all([source, target, keyFile].map(p => realpath(p)));
  if (contains(input, evidence) || contains(evidence, input) || contains(input, keyPath) || contains(evidence, keyPath)) {
    throw new Error('Separate private directories required');
  }
  // Freeze the catalog, audit key and independent pins for the whole run.
  // Window scans always replace both single-generation coordinates below.
  const options = {
      producer: local(input), latest: local(join(input, 'latest')), storage: local(evidence),
      catalog: alertCatalog(listRivers(), routeInventory), slot: Number(slot), generated: Number(generated),
      clock: Date.now, key: await readFile(keyPath),
      pins: pinsFile ? await readPins(pinsFile, [input, evidence]) : undefined,
  };
  if (options.key.length !== 32) throw Error('Invalid key');
  if (!mode) return withOwner(evidence, async () => {
    const result = await observeNotificationGeneration(options);
    console.log(JSON.stringify({ ...result, signedSources: !!pinsFile }));
    if (!result.timely) process.exitCode = 1;
  });

  const start = utcHour(slot) * 3_600_000;
  const hours = Number(generated);
  const drain = publicationConsumer(options.producer, start, hours, async (slot, generated, pinned) => {
    const result = await observeNotificationGeneration({ ...options, slot, generated, producer: pinned });
    if (result.timely) return 'timely';
    return [result.threshold, result.today, result.weekend].some(r => r.status === 'unverified')
      ? 'unverified' : 'late';
  }, replayHint(options.storage, options.key));
  const until = start + hours * 3_600_000 + 420_000 + grace;
  let previous = '';
  async function scan() {
    // Release the evidence lock between batches and discover new commits
    // before reading more archives. The final pass drains the whole queue.
    const report = await withOwner(evidence, () => {
      const now = Date.now();
      return drain(now, mode === '--follow' && now < until ? 8 : Infinity);
    });
    if (!report) return; // Another owner is active. Follow mode will retry.
    const line = JSON.stringify(report);
    if (line !== previous) console.log(line);
    previous = line;
    process.exitCode = report.timely && !report.late && !report.unresolved && !report.missing &&
      !report.invalid && !report.pending && !report.remaining ? 0 : 1;
    return report.remaining > 0;
  }
  if (mode === '--drain') return scan();
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    await followPublications(input, until, controller.signal, scan);
    if (controller.signal.aborted) process.exitCode = 1;
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
}
main().catch(() => {
  console.error(['--drain', '--follow'].includes(process.argv[2])
    ? 'Cannot verify local publications. Supply SOURCE EVIDENCE START_UTC HOURS KEY_FILE PINS_FILE.'
    : process.argv[2] === '--history'
      ? 'Cannot confirm local history. Check EVIDENCE AUDIT_START_UTC HOUR_UTC, closed slots and the first archive.'
      : 'Cannot verify local generation. Supply SOURCE EVIDENCE SLOT_MS GENERATED_MS KEY_FILE [PINS_FILE].');
  process.exitCode = 2;
});
