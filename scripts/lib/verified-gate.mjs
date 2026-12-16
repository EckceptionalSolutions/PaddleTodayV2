import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Use GitHub's job and step results. Never download or execute a pull request artifact.
export async function canReuseTests({ read, repository, id, tree }) {
  if (!/^[1-9]\d*$/.test(id) || !/^[a-f0-9]{40}$/.test(tree)) return false;
  try {
    const path = `/repos/${repository}/actions/runs/${id}`;
    const run = await read(path);
    if (String(run.id) !== id || run.path !== '.github/workflows/operations-gates.yml' ||
        run.head_repository?.full_name !== repository || run.event !== 'pull_request' ||
        run.status !== 'completed' || run.conclusion !== 'success' || !Number.isSafeInteger(run.run_attempt)) return false;
    const { jobs } = await read(`${path}/attempts/${run.run_attempt}/jobs`);
    const gate = jobs.find(job => job.name === 'Evidence, safety, tests, rollback');
    return gate?.conclusion === 'success' &&
      gate.steps.some(step => step.name === 'Run operations gatekeeper' && step.conclusion === 'success') &&
      jobs.some(job => job.name === `Enable auto-merge after gates (tree ${tree})` && job.conclusion === 'success');
  } catch {
    return false;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_REPOSITORY: repository, GATE_RUN_ID: id, GITHUB_OUTPUT: output } = process.env;
  const tree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim();
  const read = path => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', timeout: 15000, stdio: 'pipe' }));
  const reuse = await canReuseTests({ read, repository, id, tree });
  console.log(reuse ? `Reusing full tests from run ${id} for tree ${tree}` : 'No matching full gate. Running deployment tests.');
  appendFileSync(output, `reuse=${reuse}\n`);
}
