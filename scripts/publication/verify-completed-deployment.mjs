import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { githubClient, matchingHandoffs, observeHandoff } from './merged-deployments.mjs';

const repository = process.env.GITHUB_REPOSITORY;
const runId = Number(process.env.DEPLOYMENT_RUN_ID);
const api = githubClient(repository, process.env.GH_TOKEN);

function download(id, name) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-handoff-'));
  try {
    execFileSync('gh', ['run', 'download', String(id), '--repo', repository, '--name', name, '--dir', dir], { timeout: 30000 });
    return JSON.parse(readFileSync(join(dir, 'publication-handoff.json'), 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The requesting job may still be finalizing when the checker starts.
// Retry discovery on transient read errors. An empty result is normal for a
// direct deployment or a deployment that finished before the watch was saved.
let matches;
for (let attempt = 0; ; attempt++) {
  try {
    matches = await matchingHandoffs({ api, repository, runId, download });
    break;
  } catch (error) {
    const retries = error.message.includes('Deployment is still running') ? 12 : 2;
    if (attempt >= retries || /HTTP (401|403)\b/.test(error.message)) throw error;
    await sleep(5000);
  }
}
const summary = ['## Deployment ' + runId, ''];
if (!matches.length) summary.push('No matching merged handoff. No publication success inferred.');
for (const { id, handoff } of matches) {
  const link = `https://github.com/${repository}/actions/runs/${id}`;
  mkdirSync('publication-results', { recursive: true });
  let result;
  try {
    await observeHandoff({ api, handoff, onReport: report => {
      result = { ...report, handoffRunId: id, sourceRevision: handoff.sourceRevision, triggerRunId: runId };
      writeFileSync(`publication-results/${id}.json`, JSON.stringify(result, null, 2) + '\n');
    } });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
  summary.push(`- [Handoff ${id}](${link}) · ${handoff.sourceRevision} · **${result?.status ?? 'invalid handoff'}**`);
  for (const run of result?.runs ?? []) {
    summary.push(`  - [Run ${run.id}](${run.url}) · ${run.conclusion ?? run.status}`);
  }
}
console.log(summary.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
