import { readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { parse } from 'yaml';
import { it, expect } from 'vitest';
import { matchesDeploymentPaths, productionWorkflows } from '../publication/merged-deployments.mjs';
import { apiRuntimeResources, apiOptionalRuntimeResources } from './api-package.mjs';

const sharedBuild = [
  'astro.config.mjs', 'scripts/sync-design-tokens.mjs', 'scripts/sync-public-scripts.mjs',
  'scripts/generate-explore-map-overview.ts', 'scripts/emit-route-consolidation-redirects.mjs',
  'scripts/emit-sitemap-index-lastmod.mjs',
];

// The API ships a copy of the static site. Trace the Astro frontmatter too,
// particularly its imports of geometry helpers from the server directory.
const pages = readdirSync('src/pages', { recursive: true, encoding: 'utf8' })
  .filter(path => /\.(astro|ts|js)$/.test(path) && !path.endsWith('.test.ts')).map(path => 'src/pages/' + path.replaceAll('\\', '/'));

for (const workflow of productionWorkflows) {
  it('covers the runtime and build dependencies of ' + workflow, async () => {
    const config = parse(readFileSync('.github/workflows/' + workflow, 'utf8'));
    const patterns = config.on.push.paths;
    const worker = workflow === 'azure-container-apps-snapshot-worker.yml';
    const scripts = Array.from(JSON.stringify(config.jobs).matchAll(/scripts\/[\w-]+\.(?:mjs|ts)\b/g), m => m[0]);
    const inputs = worker ? ['src/server/river-snapshot.ts'] : [...sharedBuild, ...pages];
    if (workflow === 'azure-app-service-api.yml') {
      inputs.push('src/server/bootstrap.ts', 'scripts/api-verification-fixture.ts', 'scripts/deployment-smoke.mjs');
    }
    const result = await build({
      entryPoints: [...new Set([...inputs, ...scripts])],
      bundle: true, splitting: true, metafile: true, write: false, outdir: 'tmp/deployment-inputs',
      platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent',
      loader: { '.css': 'text' },
      tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } },
      plugins: [{
        name: 'astro-frontmatter',
        setup(builder) {
          builder.onLoad({ filter: /\.astro$/ }, ({ path }) => ({
            contents: readFileSync(path, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/m)?.[1] ?? '',
            loader: 'ts',
          }));
        },
      }],
    });
    const paths = new Set(Object.keys(result.metafile.inputs).map(path => path.split('?')[0]));
    for (const file of Object.values(result.metafile.inputs)) {
      for (const entry of file.imports) {
        if (entry.external && entry.path.startsWith('@paddletoday/')) {
          paths.add('packages/' + entry.path.split('/')[1] + '/package.json');
        }
      }
    }
    if (!worker) {
      for (const resource of [...apiRuntimeResources, ...apiOptionalRuntimeResources]) paths.add(resource);
    }
    expect(paths.has(worker ? 'src/lib/scoring.ts' : 'src/server/routes/river-geometry.ts')).toBe(true);
    const missing = [...paths].filter(path => !matchesDeploymentPaths([path], patterns));
    expect(missing, 'Add uncovered inputs to the workflow push paths').toEqual([]);
  }, 30_000);
}
