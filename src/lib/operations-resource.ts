import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

declare const __PADDLETODAY_COMPRESSED_OPERATIONS__: boolean;

// Only the compiled API uses the compressed resources. Local tools and
// Astro read the source files directly, independent of any stale copies.
export function readOperationsResource(path: string): string {
  if (typeof __PADDLETODAY_COMPRESSED_OPERATIONS__ !== 'undefined' && __PADDLETODAY_COMPRESSED_OPERATIONS__) {
    return gunzipSync(readFileSync(path + '.gz')).toString('utf8');
  }
  return readFileSync(path, 'utf8');
}
