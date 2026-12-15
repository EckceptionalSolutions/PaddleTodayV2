import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { timerName, verificationTimers } from './lib/snapshot-execution.mjs';

const repo = 'EckceptionalSolutions/PaddleTodayV2';
const api = (...args) => JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8' }));
const known = api('repos/' + repo + '/environments?per_page=100');
assert.equal(known.total_count, known.environments.length, 'Inspect all environments before creating timers');

for (const minutes of verificationTimers) {
  const name = timerName(minutes);
  const path = 'repos/' + repo + '/environments/' + name;
  if (!known.environments.some(item => item.name.toLowerCase() === name)) {
    assert.ok(process.argv.includes('--create-missing'), 'Missing environment ' + name);
    api(path, '--method', 'PUT', '-F', 'wait_timer=' + minutes);
  }
  const environment = api(path);
  const rules = environment.protection_rules;
  assert.ok(rules.length === 1 && rules[0].type === 'wait_timer' && rules[0].wait_timer === minutes,
    'Inspect protection rules for ' + name + ' before deploying');
  console.log(name, 'verified');
}
