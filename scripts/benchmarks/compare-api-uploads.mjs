// Compare two isolated staged API directories locally. Report counts, never file contents.
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';

async function inventory(root) {
  const files = new Map();
  async function visit(relative) {
    for (const entry of await readdir(join(root, relative), { withFileTypes: true })) {
      const path = join(relative, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) files.set(path, (await lstat(join(root, path))).size);
      else throw Error('Compare only regular files in a staged API package');
    }
  }
  await visit('');
  if (!files.has('api-package-manifest.json') || !files.has('server.mjs')) throw Error('Expected a staged API package');
  return files;
}

async function hash(file) {
  return createHash('sha256').update(await readFile(file)).digest('hex');
}

if (process.argv.length !== 4) throw Error('Supply previous and current staged API package directories');
const [previous, current] = await Promise.all(process.argv.slice(2).map(path => realpath(path)));
if (previous === current) throw Error('Use two distinct package directories');
const [before, after] = await Promise.all([inventory(previous), inventory(current)]);
const report = {
  unchanged: { files: 0, bytes: 0 }, changed: { files: 0, bytes: 0 },
  added: { files: 0, bytes: 0 }, removed: { files: 0, bytes: 0 },
};
for (const [name, bytes] of after) {
  const group = !before.has(name) ? report.added
    : before.get(name) === bytes && await hash(join(previous, name)) === await hash(join(current, name))
      ? report.unchanged : report.changed;
  group.files++;
  group.bytes += bytes;
}
for (const [name, bytes] of before) {
  if (after.has(name)) continue;
  report.removed.files++;
  report.removed.bytes += bytes;
}
console.log(JSON.stringify(report, null, 2));
