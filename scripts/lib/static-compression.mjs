import { constants } from 'node:fs';
import { readFile, readdir, writeFile, copyFile, mkdir, stat } from 'node:fs/promises';
import { relative, join, sep } from 'node:path';
import { gzip, gunzipSync } from 'node:zlib';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';

const compress = promisify(gzip);

// Build the fallback directly in its final form. Each source is visited once.
// Independent package verification still compares every output to the source.
export async function packageStaticSite(root, destination) {
  const staticSource = { files: 0, bytes: 0 };
  const packaged = { files: 0, bytes: 0 };
  const staticCompression = { files: 0, sourceBytes: 0, compressedBytes: 0 };
  const inventory = new Map();
  const files = [];
  async function collect(parent, target) {
    await mkdir(target);
    for (const entry of await readdir(parent, { withFileTypes: true })) {
      const path = join(parent, entry.name), output = join(target, entry.name);
      if (entry.isDirectory()) await collect(path, output);
      else if (!entry.isFile()) throw new Error('Unexpected link or special file in API static resources: ' + path);
      else if (entry.name === '.static-compression.json') throw new Error('Static output is already compressed.');
      else files.push({ path, output });
    }
  }
  await collect(root, destination);
  async function pack() {
    for (let file; (file = files.pop());) {
      const { path, output } = file;
      if (path.endsWith('.html')) {
        const source = await readFile(path), compressed = await compress(source, { level: 6 });
        await writeFile(output + '.gz', compressed, { flag: 'wx' });
        const saved = await readFile(output + '.gz');
        if (!saved.equals(compressed) || !gunzipSync(saved).equals(source)) throw new Error('HTML verification failed: ' + path);
        const key = relative(destination, output + '.gz').split(sep).join('/');
        inventory.set(key, { sourceBytes: source.length, sha256: createHash('sha256').update(source).digest('hex') });
        staticCompression.files++;
        staticCompression.sourceBytes += source.length;
        staticCompression.compressedBytes += saved.length;
        staticSource.bytes += source.length;
        packaged.bytes += saved.length;
      } else {
        await copyFile(path, output, constants.COPYFILE_EXCL);
        const { size } = await stat(output);
        staticSource.bytes += size;
        packaged.bytes += size;
      }
      staticSource.files++;
      packaged.files++;
    }
  }
  const results = await Promise.allSettled(Array.from({ length: 8 }, pack));
  const failure = results.find(result => result.status === 'rejected');
  if (failure) throw failure.reason;
  const index = JSON.stringify(Object.fromEntries([...inventory].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))) + '\n';
  await writeFile(join(destination, '.static-compression.json'), index, { flag: 'wx' });
  packaged.files++;
  packaged.bytes += Buffer.byteLength(index);
  return { static: packaged, staticSource, staticCompression };
}
