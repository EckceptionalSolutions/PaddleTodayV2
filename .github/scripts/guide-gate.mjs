import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Compare complete Git tree entries. New paths, deletions, renames (reported as
// delete/add), symlinks and permission changes all use the full gate.
export function guideEdits(rawDiff, allowedPaths) {
  if (!rawDiff.endsWith('\0')) return [];
  const fields = rawDiff.slice(0, -1).split('\0');
  const guides = [];
  for (let index = 0; index < fields.length; index += 2) {
    const path = fields[index + 1];
    if (!/^:100644 100644 [0-9a-f]+ [0-9a-f]+ M$/.test(fields[index]) || !allowedPaths.has(path)) return [];
    guides.push(path);
  }
  return guides;
}

function verifyPullRequest() {
  const { BASE_SHA, HEAD_SHA, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, RUNNER_TEMP } = process.env;
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  const policy = JSON.parse(readFileSync('docs/operations/gate-policy.json', 'utf8'));
  let guides = [];
  try {
    // Actions checks out a test merge. Diff its tree against its base parent
    // only if BOTH parents match this event, including after base updates.
    if (git('show', '-s', '--format=%P', 'HEAD').trim() === `${BASE_SHA} ${HEAD_SHA}`) {
      const diff = git('diff', '--raw', '--no-renames', '-z', BASE_SHA, 'HEAD', '--');
      guides = guideEdits(diff, new Set(policy.documentationOnly.modifiedGuides));
    }
  } catch {
    console.log('Could not establish the complete PR diff. Running the full gate.');
  }
  if (guides.length === 0) return;

  // Select the guide path before validation so a failed guide check is visible.
  appendFileSync(GITHUB_OUTPUT, 'mode=guides\n');
  const record = { base: BASE_SHA, head: HEAD_SHA, guides, passed: false };
  try {
    git('diff', '--check', BASE_SHA, 'HEAD', '--');
    for (const path of guides) {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
      if (!text.trim() || text.includes('\0')) throw new Error(`Expected nonempty Markdown text in ${path}`);
    }
    record.passed = true;
  } finally {
    writeFileSync(join(RUNNER_TEMP, 'guide-verification.json'), JSON.stringify(record, null, 2) + '\n');
    appendFileSync(GITHUB_STEP_SUMMARY, [
      '## Guide verification', '',
      `**${record.passed ? 'Passed' : 'Failed'}** · checked the diff for whitespace errors and conflict markers, and the changed guides for nonempty UTF-8 text.`,
      '', ...guides.map(path => `- \`${path}\``), '',
    ].join('\n'));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) verifyPullRequest();
