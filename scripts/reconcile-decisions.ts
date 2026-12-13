import { readFile } from 'node:fs/promises';
import { reconcileDecisions, renderReconciliation } from './lib/decision-reconciliation';

async function read(path: string) {
  return JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
}

async function main() {
  const [weekly, counts, format, ...rest] = process.argv.slice(2);
  if (!weekly || !counts || (format && format !== '--json') || rest.length) {
    throw Error('Invalid arguments');
  }
  const result = reconcileDecisions(await read(weekly), await read(counts));
  console.log(format ? JSON.stringify(result, null, 2) : renderReconciliation(result));
  if (!result.allMatched) process.exitCode = 1;
}

main().catch(() => {
  // JSON parsing and provider errors can contain private input or file paths.
  console.error('Cannot compare counts. Supply weekly.json and aggregate-counts.json for the same reporting week, optionally followed by --json.');
  process.exitCode = 2;
});
