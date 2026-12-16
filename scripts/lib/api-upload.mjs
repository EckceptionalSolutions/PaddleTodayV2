import { linkSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Stage on the same filesystem as the isolated npm install. Treat both trees
// as read-only after this step so the verifier sees exactly what Azure gets.
export function stageApiUpload(directory) {
  const source = resolve(directory);
  const destination = source + '-upload';
  const totals = { uploadFiles: 0, uploadBytes: 0, omittedFiles: 0, omittedBytes: 0 };
  function stage(input, output, dependency) {
    mkdirSync(output);
    for (const entry of readdirSync(input, { withFileTypes: true })) {
      const from = join(input, entry.name);
      const to = join(output, entry.name);
      if (entry.isDirectory()) {
        stage(from, to, dependency || (input === source && entry.name === 'node_modules'));
        continue;
      }
      if (!entry.isFile()) throw new Error('Expected a regular file in API upload: ' + from);
      const bytes = statSync(from).size;
      if (dependency && /(?:\.d\.[cm]?ts(?:\.map)?|\.[cm]?js\.map)$/.test(entry.name)) {
        totals.omittedFiles++;
        totals.omittedBytes += bytes;
        continue;
      }
      linkSync(from, to);
      totals.uploadFiles++;
      totals.uploadBytes += bytes;
    }
  }
  stage(source, destination, false);
  return totals;
}
