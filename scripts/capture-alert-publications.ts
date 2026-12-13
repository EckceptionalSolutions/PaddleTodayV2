// Local, already exported inputs only. Never invoke the snapshot producer,
// infer commits from consumer state, or issue a notification.
import { audiencePath, readAudience } from '../src/lib/alert-audience';
import { mutateJson } from '../src/lib/blob-storage';
import { frozenPublication, rawPublicationKey } from '../src/lib/frozen-publication';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  captureAlertPublication, closeProducerSlot, producerKey, validProducerSlot, type ProducerSlot,
} from '../src/lib/alert-producer-inventory';
import { createJsonStorage } from '../src/lib/blob-storage';
import { catalogRevision } from '../src/lib/catalog-coverage';
import { listRivers, listScoredRivers } from '../src/lib/rivers';

async function main() {
  const [source, target, slotText, frozenDirectory] = process.argv.slice(2);
  if (!source || !target || resolve(source) === resolve(target) || !/^\d+$/.test(slotText)) throw new Error();
  const slot = Number(slotText);
  const read = async <T>(name: string) => JSON.parse(await readFile(resolve(source, name), 'utf8')) as T;
  const record = await read<ProducerSlot>(producerKey(slot));
  if (!validProducerSlot(record, slot, Date.now())) throw new Error();
  const storage = createJsonStorage({
    localDirectory: target, label: 'local alert export', space: 0,
    validate: value => value !== null && typeof value === 'object',
  });
  // Save all independent commits before attempting even the first snapshot.
  await closeProducerSlot(storage, record);
  const catalog = { revision: catalogRevision(listRivers()), slugs: listScoredRivers().map(route => route.slug) };
  const issues: { generated: number; reason: string }[] = [];
  let captured = 0;
  for (const { generated, published, activeRecipients, detailManifest } of record.commits) {
    let reason = 'audience_unavailable';
    try {
      const population = await read<{ generated: number; recipients: number }>(audiencePath(generated));
      if (population.generated !== generated || !Number.isSafeInteger(population.recipients) || population.recipients < 0) {
        throw new Error();
      }
      const proof = readAudience(population, generated, population.recipients);
      if (proof) {
        reason = 'audience_conflict';
        await mutateJson<unknown>({
          storage, blobName: audiencePath(generated), initial: null, skipUnchanged: true,
          mutate(prior) {
            if (prior !== null && readAudience(prior, generated, population.recipients)?.audienceMac !== proof.audienceMac) {
              throw new Error();
            }
            return prior ?? proof;
          },
        });
      } else if (population.recipients > 0) {
        issues.push({ generated, reason: 'audience_unverified' });
      }
      reason = 'archive_or_journal_failure';
      const raw = detailManifest
        ? await frozenPublication(JSON.parse(await readFile(resolve(frozenDirectory ?? source, rawPublicationKey(generated)), 'utf8')), slot, generated)
        : { kind: 'local' as const, readJson: <T>(name: string) => read<T>('raw/' + generated + '/' + name) };
      await captureAlertPublication(storage, raw, catalog, { slot, generated, published, recipients: population.recipients });
      captured++;
      if (activeRecipients !== population.recipients) issues.push({ generated, reason: 'population_unconfirmed' });
    } catch {
      // Do not leak paths, payloads or raw errors. Other commits are independent.
      issues.push({ generated, reason });
    }
  }
  console.log(JSON.stringify({ slot, published: record.commitCount, captured, issues }, null, 2));
  if (issues.length) process.exitCode = 1;
}

main().catch(() => {
  console.error('Cannot stage a confirmed local publication slot. Supply EXPORT_DIR AUDIT_DIR SLOT_MS [ARCHIVE_DIR].');
  process.exitCode = 2;
});
