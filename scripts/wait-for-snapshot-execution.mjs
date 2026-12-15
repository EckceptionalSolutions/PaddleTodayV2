import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { findDeploymentExecution, waitForSnapshotExecution } from './lib/snapshot-execution.mjs';

const job = process.env.AZURE_CONTAINER_APPS_JOB, group = process.env.AZURE_RESOURCE_GROUP;
for (const value of [job, group]) assert.match(value, /^[a-z0-9-]+$/);
const expectedImage = process.env.SNAPSHOT_IMAGE;
assert.match(expectedImage, /^ghcr\.io\/eckceptionalsolutions\/paddletoday-worker@sha256:[a-f0-9]{64}$/);
const deploymentStart = Date.parse(process.env.SNAPSHOT_DEPLOYMENT_START);
assert.ok(Number.isFinite(deploymentStart), 'Missing worker deployment start time');
const query = '{name:name,status:properties.status,startTime:properties.startTime,endTime:properties.endTime,images:properties.template.containers[].image}';
async function readAzure(args, projection) {
  const result = await promisify(execFile)(process.platform === 'win32' ? 'az.cmd' : 'az', [
    'containerapp', 'job', 'execution', ...args, '--name', job, '--resource-group', group,
    '--query', projection, '--output', 'json', '--only-show-errors',
  ], { timeout: 30000, windowsHide: true, shell: process.platform === 'win32' });
  return JSON.parse(result.stdout);
}

const execution = await waitForSnapshotExecution({
  expectedImage,
  // Count the environment timer against the observation window. Always
  // inspect once, even after a queue delay or a retry of only this job.
  timeoutMs: Math.max(0, deploymentStart + 45 * 60000 - Date.now()),
  findExecution: async () => {
    const runs = await readAzure(['list'], `[].${query}`);
    return findDeploymentExecution(runs, expectedImage, deploymentStart);
  },
  readExecution: name => readAzure(['show', '--job-execution-name', name], query),
  onAttempt: value => console.log(JSON.stringify(value)),
});
await writeFile('snapshot-verification-execution.json', JSON.stringify(execution, null, 2) + '\n');
