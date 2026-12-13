import { mkdir, readFile, realpath, rmdir } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { observeNotificationGeneration } from '../src/lib/alert-open-observer';
import { alertCatalog } from '../src/lib/alert-publication';
import { createJsonStorage } from '../src/lib/blob-storage';
import { listRivers } from '../src/lib/rivers';

async function main() {
  const [source, target, slot, generated, keyFile, ...extra] = process.argv.slice(2);
  if (!source || !target || !keyFile || extra.length || !/^\d+$/.test(slot) || !/^\d+$/.test(generated)) {
    throw new Error('Arguments');
  }
  const [input, evidence, keyPath] = await Promise.all([source, target, keyFile].map(p => realpath(p)));
  function contains(root: string, file: string) {
    const path = relative(root, file);
    return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep);
  }
  if (contains(input, evidence) || contains(evidence, input) || contains(input, keyPath) || contains(evidence, keyPath)) {
    throw new Error('Separate private directories required');
  }
  const local = (localDirectory: string) => createJsonStorage({
    localDirectory, label: 'local observation', space: 0,
    validate: value => value !== null && typeof value === 'object',
  });
  // The local JSON store serializes within a process only. Refuse an
  // overlapping command rather than race on shared state or history.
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
    const result = await observeNotificationGeneration({
      producer: local(input), latest: local(join(input, 'latest')), storage: local(evidence),
      catalog: alertCatalog(listRivers()), slot: Number(slot), generated: Number(generated),
      clock: Date.now, key: await readFile(keyPath),
    });
    console.log(JSON.stringify(result));
    if (!result.timely) process.exitCode = 1;
  } finally {
    await rmdir(lock);
  }
}
main().catch(() => {
  console.error('Cannot verify local generation. Supply SOURCE EVIDENCE SLOT_MS GENERATED_MS KEY_FILE.');
  process.exitCode = 2;
});
