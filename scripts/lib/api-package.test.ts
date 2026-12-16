import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, sep, basename } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { stageApiUpload } from './api-upload.mjs';
import { createApiPackage, apiRuntimeResources } from './api-package.mjs';

const temporary: string[] = [];
afterEach(async () => {
  for (const path of temporary.splice(0)) {
    if (!resolve(path).startsWith(resolve(tmpdir()) + sep) || !basename(path).startsWith('paddle-api-package-')) throw new Error('Unexpected cleanup target');
    await rm(path, { recursive: true, force: true });
  }
});
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'paddle-api-package-')); temporary.push(root);
  async function file(path: string, value: string) { await mkdir(dirname(join(root, path)), { recursive: true }); await writeFile(join(root, path), value); }
  for (const path of ['package.json', 'package-lock.json']) await file(path, await readFile(path, 'utf8'));
  await file('src/server/bootstrap.ts', "const {value} = await import('../lib/operations'); console.log(JSON.stringify({value}));");
  await file('src/lib/operations-resource.ts', await readFile('src/lib/operations-resource.ts', 'utf8'));
  await file('src/lib/operations.ts', "import {readOperationsResource} from './operations-resource'; import {answer} from './value'; export const value={answer,resource:JSON.parse(readOperationsResource('docs/operations/state-registry.json'))};");
  await file('src/lib/value.ts', 'export const answer: number = 42;');
  await file('src/lib/unused.test.ts', 'throw new Error("Do not package tests");');
  await file('src/data/generated/route-access-registry.json', '{"unused":true}');
  for (const path of apiRuntimeResources) await file(path, JSON.stringify({ path, retained: true }, null, 2));
  for (const [path, value] of [['index.html', '<html>Home</html>'], ['404.html', '<html>Not found</html>'], ['rivers/route/index.html', '<html>Route</html>'], ['data/canonical-river-geometries/routes/route.json', '{"geometry":true}'], ['gallery/photo.jpg', 'photo']]) await file('dist/' + path, value);
  return { root, destination: join(root, 'package') };
}

describe('compiled API deployment manifest', () => {
  it('stages only runtime dependency files while preserving the install and all static assets', async () => {
    const { destination } = await fixture();
    const keep = ['dist/app.js.map', 'dist/file.d.ts', 'server.mjs', '.deployment', 'node_modules/pkg/LICENSE',
      'node_modules/pkg/index.cjs', 'node_modules/pkg/file.map', 'node_modules/pkg/addon.node', 'node_modules/pkg/package.json'];
    const omit = ['index.d.ts', 'index.d.mts.map', 'index.d.cts', 'index.cjs.map', 'index.mjs.map', 'index.js.map']
      .map(name => 'node_modules/pkg/node_modules/nested/' + name);
    for (const file of [...keep, ...omit]) {
      await mkdir(dirname(join(destination, file)), { recursive: true });
      await writeFile(join(destination, file), 'ok');
    }
    expect(stageApiUpload(destination)).toEqual({
      uploadFiles: keep.length, uploadBytes: keep.length * 2,
      omittedFiles: omit.length, omittedBytes: omit.length * 2,
    });
    for (const file of keep) expect(await readFile(join(destination + '-upload', file), 'utf8')).toBe('ok');
    for (const file of omit) {
      expect(await readFile(join(destination, file), 'utf8')).toBe('ok');
      await expect(readFile(join(destination + '-upload', file))).rejects.toMatchObject({ code: 'ENOENT' });
    }
    expect(() => stageApiUpload(destination)).toThrow(/EEXIST/);
  });

  it('runs the reachable compiled graph independently and preserves static and required admin resources', async () => {
    const { root, destination } = await fixture();
    const manifest = await createApiPackage({ root, destination });
    expect(manifest.sourceInputs).toEqual(['src/lib/operations-resource.ts', 'src/lib/operations.ts', 'src/lib/value.ts', 'src/server/bootstrap.ts']);
    expect((await readdir(destination)).sort()).toEqual(['.deployment', 'api-package-manifest.json', 'automations', 'dist', 'docs', 'package-lock.json', 'package.json', 'server.mjs']);
    const execution = await promisify(execFile)(process.execPath, ['server.mjs'], { cwd: destination, windowsHide: true });
    expect(JSON.parse(execution.stdout).value).toEqual({ answer: 42, resource: { path: apiRuntimeResources[0], retained: true } });
    for (const path of apiRuntimeResources) {
      expect(JSON.parse(gunzipSync(await readFile(join(destination, path + '.gz'))).toString())).toEqual(JSON.parse(await readFile(join(root, path), 'utf8')));
      await expect(readFile(join(destination, path))).rejects.toMatchObject({ code: 'ENOENT' });
    }
    expect(manifest.staticSource.files).toBe(5);
    expect(manifest.static.files).toBe(6);
    expect(manifest.staticCompression.files).toBe(3);
    expect(manifest.static.bytes).toBe(manifest.staticSource.bytes - manifest.staticCompression.sourceBytes
      + manifest.staticCompression.compressedBytes + (await readFile(join(destination, 'dist/.static-compression.json'))).length);
    expect(await readFile(join(destination, 'dist/gallery/photo.jpg'), 'utf8')).toBe('photo');
    expect(gunzipSync(await readFile(join(destination, 'dist/index.html.gz'))).toString()).toBe('<html>Home</html>');
    expect(gunzipSync(await readFile(join(destination, 'dist/rivers/route/index.html.gz'))).toString()).toBe('<html>Route</html>');
    expect(await readFile(join(root, 'dist/index.html'), 'utf8')).toBe('<html>Home</html>');
    expect(await readFile(join(destination, 'dist/data/canonical-river-geometries/routes/route.json'), 'utf8')).toBe('{"geometry":true}');
    const pkg = JSON.parse(await readFile(join(destination, 'package.json'), 'utf8'));
    expect(pkg.scripts.start).toBe('node server.mjs --static dist');
    expect(pkg.dependencies.tsx).toBeUndefined();
    expect(pkg.overrides).toEqual(JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).overrides);
  });

  it('rejects precompressed collisions while leaving the input intact', async () => {
    const { root, destination } = await fixture();
    await writeFile(join(root, 'dist/index.html.gz'), 'existing');
    await expect(createApiPackage({ root, destination })).rejects.toMatchObject({ code: 'EEXIST' });
    expect(await readFile(join(root, 'dist/index.html.gz'), 'utf8')).toBe('existing');
  });

  it('refuses dirty destinations and output nested inside static input', async () => {
    const { root, destination } = await fixture();
    await mkdir(destination); await writeFile(join(destination, 'keep.txt'), 'user work');
    await expect(createApiPackage({ root, destination })).rejects.toThrow('new or empty');
    expect(await readFile(join(destination, 'keep.txt'), 'utf8')).toBe('user work');
    await expect(createApiPackage({ root, destination: join(root, 'dist/package') })).rejects.toThrow('outside static');
  });

  it('bakes the release identity into the running bundle rather than mutable environment or manifest values', async () => {
    const { root, destination } = await fixture();
    const revision = 'a'.repeat(40);
    await writeFile(join(root, 'src/server/build-revision.ts'), await readFile('src/server/build-revision.ts', 'utf8'));
    await writeFile(join(root, 'src/server/bootstrap.ts'), "import {apiBuildRevision} from './build-revision'; console.log(JSON.stringify({buildRevision:apiBuildRevision}));");
    const manifest = await createApiPackage({ root, destination, revision });
    expect(manifest.buildRevision).toBe(revision);
    await writeFile(join(destination, 'api-package-manifest.json'), JSON.stringify({ ...manifest, buildRevision: 'b'.repeat(40) }));
    const execution = await promisify(execFile)(process.execPath, ['server.mjs'], { cwd: destination, windowsHide: true, env: { ...process.env, GITHUB_SHA: 'b'.repeat(40), DEPLOYMENT_EXPECTED_REVISION: 'b'.repeat(40) } });
    expect(JSON.parse(execution.stdout).buildRevision).toBe(revision);
  });

  it('rejects ambiguous release labels before creating a package', async () => {
    const { root, destination } = await fixture();
    await expect(createApiPackage({ root, destination, revision: 'main' })).rejects.toThrow('full 40-character');
    await expect(readdir(destination)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
