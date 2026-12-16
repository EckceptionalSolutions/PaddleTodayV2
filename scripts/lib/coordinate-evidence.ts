import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import path from 'node:path';

export const evidencePath = path.resolve('docs/route-coordinate-authoritative-evidence.json.gz');

export function encodeEvidence(report: unknown) {
  return gzipSync(JSON.stringify(report, null, 2) + '\n', { level: 9 });
}

export function readEvidence<T>(file = evidencePath): T {
  return JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')) as T;
}

// Research checkouts can omit the provider inventory. A corrupt file must
// never be mistaken for an absent provider when generating the registry.
export function optionalEvidence<T>(file = evidencePath) {
  try { return readEvidence<T>(file); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}
