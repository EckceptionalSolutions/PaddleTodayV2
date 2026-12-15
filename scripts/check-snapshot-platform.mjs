import { execFile } from 'node:child_process';
import { appendFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { platformPlan } from './lib/snapshot-platform.mjs';

async function read(...args) {
  const windows = process.platform === 'win32';
  const command = windows ? process.env.ComSpec : 'az';
  const prefix = windows ? ['/d', '/s', '/c', 'az.cmd'] : [];
  const { stdout } = await promisify(execFile)(command, [...prefix, ...args, '--only-show-errors'], {
    windowsHide: true, timeout: 120000, env: { ...process.env, AZURE_CORE_OUTPUT: 'json' },
  });
  return JSON.parse(stdout);
}

const plan = await platformPlan({
  read, group: process.env.AZURE_RESOURCE_GROUP, name: process.env.AZURE_CONTAINER_APPS_ENVIRONMENT,
  force: process.env.PROVISION_SNAPSHOT_PLATFORM === 'true',
});
console.log('Snapshot platform decision (%s) %s', plan.provision ? 'provision' : 'reuse', plan.reason);
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'provision=' + plan.provision + '\n');
