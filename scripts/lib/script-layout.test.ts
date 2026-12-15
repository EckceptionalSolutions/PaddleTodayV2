import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { expect, it } from 'vitest';

it('resolves script paths in every root npm command', () => {
  const commands: Record<string, string> = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  const missing = [];
  for (const [name, command] of Object.entries(commands)) {
    for (const [path] of command.matchAll(/\bscripts\/[\w./-]+\.(?:[cm]?js|ts|ps1|sh)\b/g)) {
      if (!existsSync(path)) missing.push({ name, path });
    }
  }
  expect(missing).toEqual([]);
});

it('resolves local imports without executing research, maintenance or migration commands', async () => {
  const folders = ['benchmarks', 'research', 'maintenance', 'migrations', 'historical'];
  const entryPoints = folders.flatMap(dir => readdirSync('scripts/' + dir)
    .filter(name => /\.(?:[cm]?js|ts)$/.test(name)).map(name => 'scripts/' + dir + '/' + name));
  const result = await build({
    entryPoints, platform: 'node', packages: 'external', format: 'esm',
    bundle: true, splitting: true, write: false, metafile: true, outdir: 'tmp/script-check', logLevel: 'silent',
  });
  expect(Object.keys(result.metafile.inputs)).toEqual(expect.arrayContaining(entryPoints));
}, 30_000);
