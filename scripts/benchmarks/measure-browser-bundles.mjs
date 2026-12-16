import { writeFile } from 'node:fs/promises';
import { measureBrowserBundles } from '../lib/browser-bundles.mjs';

const result = await measureBrowserBundles(process.argv[2] ?? '.local/efficiency-audit/build');
if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
