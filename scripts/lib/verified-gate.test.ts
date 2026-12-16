import { expect, it } from 'vitest';
import { canReuseTests } from './verified-gate.mjs';

const tree = 'a'.repeat(40);
const repository = 'company/project';
const run = { id: 42, path: '.github/workflows/operations-gates.yml', head_repository: { full_name: repository },
  event: 'pull_request', status: 'completed', conclusion: 'success', run_attempt: 2 };
const jobs = [
  { name: 'Evidence, safety, tests, rollback', conclusion: 'success', steps: [{ name: 'Run operations gatekeeper', conclusion: 'success' }] },
  { name: 'Enable auto-merge after gates (tree ' + tree + ')', conclusion: 'success' },
];
const inputs = { repository, id: '42', tree, read: async (path: string) => path.endsWith('/attempts/2/jobs') ? { jobs } : run };

it('allows only the exact checked out tree and the successful full gate attempt', async () => {
  expect(await canReuseTests(inputs)).toBe(true);
  expect(await canReuseTests({ ...inputs, tree: 'b'.repeat(40) })).toBe(false);
  expect(await canReuseTests({ ...inputs, id: '' })).toBe(false);
  for (const change of [{ id: 17 }, { event: 'push' }, { path: 'other' }, { head_repository: { full_name: 'fork' } },
    { conclusion: 'failure' }, { status: 'queued' }, { run_attempt: 1 }]) {
    expect(await canReuseTests({ ...inputs, read: async (path: string) =>
      path.endsWith('/attempts/2/jobs') ? { jobs } : { ...run, ...change } })).toBe(false);
  }
});

it('runs tests for guide-only gates, incomplete proof and unavailable metadata', async () => {
  for (const proof of [[], [jobs[0]], [{ ...jobs[0], steps: [{ name: 'Run operations gatekeeper', conclusion: 'skipped' }] }, jobs[1]]]) {
    expect(await canReuseTests({ ...inputs, read: async (path: string) => path.endsWith('/jobs') ? { jobs: proof } : run })).toBe(false);
  }
  expect(await canReuseTests({ ...inputs, read: async () => { throw Error('offline'); } })).toBe(false);
});
