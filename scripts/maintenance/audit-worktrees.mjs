// Run from the repository root. Refresh origin/main first if you need current
// evidence. --github also checks recent PRs for squash merges using gh.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { auditWorktrees } from '../lib/worktree-audit.mjs';

const options = process.argv.slice(2);
if (options.some(flag => !['--github', '--json'].includes(flag))) {
  throw new Error('Usage: node scripts/maintenance/audit-worktrees.mjs [--github] [--json]');
}

const pulls = options.includes('--github') ? JSON.parse(execFileSync('gh', [
  'pr', 'list', '--state', 'all', '--limit', '500', '--json',
  'number,state,baseRefName,headRefName,headRefOid,mergeCommit',
], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 })) : [];
const rows = auditWorktrees(process.cwd(), pulls);
if (options.includes('--json')) console.log(JSON.stringify(rows, null, 2));
else {
  console.table(rows.map(({ path, head, branch, evidence, holds, ignored }) => ({
    checkout: path, head: head?.slice(0, 9), branch, evidence, holds: holds.join(', '), ignored: ignored.length,
  })));
  console.log('Read-only audit from', realpathSync(process.cwd()));
  console.log('Merge evidence alone does not establish that a checkout can be removed.');
  console.log('Inspect ignored files with --json. Check running processes, linked directories and local recovery data separately.');
}
