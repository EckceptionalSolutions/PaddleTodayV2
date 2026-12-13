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

// The local JSON store serializes within a process only. Both commands
// must take the same lock before reading the archives or writing samples.
async function withOwner(evidence: string, run: () => Promise<void>) {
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
    await run();
  } finally {
    await rmdir(lock);
  }
}

async function main() {
  const [source, target, slot, generated, keyFile, pinsFile, ...extra] = process.argv.slice(2);
  if (source === '--history') {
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
  if (!source || !target || !keyFile || extra.length || !/^\d+$/.test(slot) || !/^\d+$/.test(generated)) {
    throw new Error('Arguments');
  }
  const [input, evidence, keyPath] = await Promise.all([source, target, keyFile].map(p => realpath(p)));
  if (contains(input, evidence) || contains(evidence, input) || contains(input, keyPath) || contains(evidence, keyPath)) {
    throw new Error('Separate private directories required');
  }
  await withOwner(evidence, async () => {
    const result = await observeNotificationGeneration({
      producer: local(input), latest: local(join(input, 'latest')), storage: local(evidence),
      catalog: alertCatalog(listRivers(), routeInventory), slot: Number(slot), generated: Number(generated),
      clock: Date.now, key: await readFile(keyPath),
      pins: pinsFile ? await readPins(pinsFile, [input, evidence]) : undefined,
    });
    console.log(JSON.stringify({ ...result, signedSources: !!pinsFile }));
    if (!result.timely) process.exitCode = 1;
  });
}
main().catch(() => {
  console.error(process.argv[2] === '--history'
    ? 'Cannot confirm local history. Check EVIDENCE AUDIT_START_UTC HOUR_UTC, closed slots and the first archive.'
    : 'Cannot verify local generation. Supply SOURCE EVIDENCE SLOT_MS GENERATED_MS KEY_FILE [PINS_FILE].');
  process.exitCode = 2;
});
