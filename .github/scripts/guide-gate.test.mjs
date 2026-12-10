import assert from 'node:assert/strict';
import test from 'node:test';
import { guideEdits } from './guide-gate.mjs';

const allowed = new Set(['README.md', 'docs/local-development.md']);
const edit = (path, change = ':100644 100644 abc123 def456 M') => `${change}\0${path}\0`;

test('selects the complete set of modified regular guides', () => {
  assert.deepEqual(guideEdits(edit('README.md') + edit('docs/local-development.md'), allowed), [...allowed]);
});

test('requires the full gate for other paths, mode changes and incomplete diffs', () => {
  for (const diff of [
    '', edit('README.md').slice(0, -1), edit('README.md') + edit('src/app.ts'),
    edit('docs/operations/runs.json'), edit('docs/route-safety-audit.md'),
    edit('README.md', ':000000 100644 000000 def456 A'),
    edit('README.md', ':100644 000000 abc123 000000 D'),
    edit('README.md', ':100644 120000 abc123 def456 T'),
    edit('README.md', ':100644 100755 abc123 def456 M'),
    edit('src/app.ts', ':100644 000000 abc123 000000 D') + edit('README.md', ':000000 100644 000000 def456 A'),
    edit('README.md\nother.md'),
  ]) assert.deepEqual(guideEdits(diff, allowed), [], JSON.stringify(diff));
});
