import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { readAlertPublication, type LocalReader } from './alert-publication';
import type { JsonStorage } from './blob-storage';
import type { RiverSummarySnapshot } from './river-snapshots';

const pack = promisify(gzip);
const unpack = promisify(gunzip);
const limit = 128 * 1024 * 1024;
const format = 'threshold-snapshots-gzip-v1';

export const rawPublicationKey = (generated: number) => 'raw/' + generated + '.json';

function reader(files: Record<string, unknown>): LocalReader {
  return {
    kind: 'local',
    async readJson<T>(name: string) {
      return Object.hasOwn(files, name) ? files[name] as T : null;
    },
  };
}

// Stage one create-only object before touching the mutable snapshot namespace.
// Only a separate confirmed ledger entry establishes that it was published.
export async function preservePublication(
  storage: JsonStorage, slot: number, generated: number, summary: RiverSummarySnapshot,
  prefix: string, routes: { name: string; payload: unknown }[],
) {
  const files: Record<string, unknown> = { 'summary.json': summary };
  for (const route of routes) {
    const key = route.name.slice(prefix.length + 1);
    if (!route.name.startsWith(prefix + '/') || !/^(?:details\/[a-z0-9-]+|detail-buckets-v1\/\d{2})\.json$/.test(key) ||
        Object.hasOwn(files, key)) throw Error('Invalid publication key');
    files[key] = route.payload;
  }
  const source = reader(files);
  const { manifest } = await readAlertPublication(source, {
    revision: summary.catalog!.revision, slugs: summary.rivers.map(row => row.river.slug),
  }, generated);
  const bytes = Buffer.from(JSON.stringify(files));
  if (bytes.length > limit) throw Error('Oversized publication');
  const data = (await pack(bytes, { level: 1 })).toString('base64');
  await storage.writeJson(rawPublicationKey(generated), { format, slot, generated, data }, { ifNoneMatch: '*' });
  return manifest;
}

// Only use this reader with archiveCommittedPublication or its equivalent,
// which verifies the producer's manifest and an independently supplied catalog.
export async function frozenPublication(input: unknown, slot: number, generated: number): Promise<LocalReader> {
  const row = input as Record<string, unknown> | null;
  if (row?.format !== format || row.slot !== slot || row.generated !== generated ||
      typeof row.data !== 'string' || row.data.length > 2 * limit) throw Error('Unexpected publication archive');
  const bytes = await unpack(Buffer.from(row.data, 'base64'), { maxOutputLength: limit });
  const files = JSON.parse(bytes.toString('utf8'));
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw Error('Invalid publication archive');
  return reader(files);
}
