// Read already exported metadata. Never write back to the producer or use
// the evaluated count as the expected population.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { closeProducerSlot, producerKey } from '../src/lib/alert-producer-inventory';
import { createJsonStorage } from '../src/lib/blob-storage';
import { reconcilePublicationSlot } from '../src/lib/snapshot-publication';

async function main() {
  const [source, target, text] = process.argv.slice(2);
  if (!source || !target || resolve(source) === resolve(target) || !/^\d{13}$/.test(text)) throw Error();
  const slot = Number(text);
  const read = async (name: string) => JSON.parse(await readFile(resolve(source, name), 'utf8'));
  const ledger = await read(producerKey(slot));
  const closure = await read('scheduler/' + slot + '.json');
  if (closure.slot !== slot) throw Error();
  const result = reconcilePublicationSlot(ledger, closure, Date.now());
  const output = createJsonStorage({
    localDirectory: target, label: 'closed publication', space: 0,
    validate: item => !!item && typeof item === 'object',
  });
  await closeProducerSlot(output, result);
  const unknown = result.commits.filter(item => item.activeRecipients === null).length;
  console.log(JSON.stringify({ slot, publications: result.commitCount, unconfirmedPopulations: unknown }));
  if (unknown) process.exitCode = 1;
}
main().catch(() => {
  console.error('Check the independent closure and producer attempts. No coverage can be certified.');
  process.exitCode = 2;
});
