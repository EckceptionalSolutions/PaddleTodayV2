import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

// Use NUL separators so spaces and line breaks in local paths stay intact.
function git(cwd, ...args) {
  return execFileSync('git', ['--no-optional-locks', ...args], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024,
  });
}

function parseWorktrees(raw) {
  return raw.split('\0\0').filter(Boolean).map(record => {
    const values = new Map(record.split('\0').map(field => {
      const space = field.indexOf(' ');
      return space === -1 ? [field, ''] : [field.slice(0, space), field.slice(space + 1)];
    }));
    return {
      path: values.get('worktree'), head: values.get('HEAD'),
      branch: values.get('branch')?.replace(/^refs\/heads\//, '') ?? null,
      holds: ['locked', 'prunable', 'bare'].filter(key => values.has(key)),
    };
  });
}

export function mergeEvidence(head, pulls, included) {
  if (!head) return 'unknown';
  if (included(head)) return 'ancestor';
  const match = pulls.find(pr => pr.state === 'MERGED' && pr.baseRefName === 'main'
    && pr.headRefOid === head && pr.mergeCommit?.oid && included(pr.mergeCommit.oid));
  return match ? 'merged #' + match.number : 'unconfirmed';
}

export function auditWorktrees(root, pulls = []) {
  const base = git(root, 'rev-parse', '--verify', 'refs/remotes/origin/main^{commit}').trim();
  const current = realpathSync(git(root, 'rev-parse', '--show-toplevel').trim());
  function included(sha) {
    if (!/^[0-9a-f]{40}$/.test(sha)) return false;
    try { git(root, 'merge-base', '--is-ancestor', sha, base); return true; }
    catch { return false; }
  }

  return parseWorktrees(git(root, 'worktree', 'list', '--porcelain', '-z')).map((tree, index) => {
    const { path, branch, head, holds } = tree;
    const ignored = [];
    const evidence = mergeEvidence(head, pulls, included);
    if (index === 0) holds.push('primary');
    if (!branch) holds.push('detached');
    if (pulls.some(pr => pr.state === 'OPEN' && (pr.headRefName === branch || pr.headRefOid === head))) holds.push('open PR');
    if (evidence === 'unknown' || evidence === 'unconfirmed') holds.push('verify history');
    try {
      const physical = realpathSync(path);
      if (physical === current) holds.push('current');
      // An abandoned directory might inherit an enclosing repository.
      if (realpathSync(git(path, 'rev-parse', '--show-toplevel').trim()) !== physical
        || git(path, 'rev-parse', 'HEAD').trim() !== head) throw new Error('registration mismatch');
      const metadata = git(path, 'rev-parse', '--absolute-git-dir').trim();
      const operations = ['MERGE_HEAD', 'BISECT_START', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-apply', 'rebase-merge', 'sequencer', 'index.lock'];
      if (operations.some(name => existsSync(join(metadata, name)))) holds.push('Git operation');
      const status = git(path, 'status', '--porcelain=v1', '-z', '--ignored=matching', '--untracked-files=normal');
      let changes = false;
      for (const entry of status.split('\0')) {
        if (entry.startsWith('!! ')) ignored.push(entry.slice(3));
        else if (entry) changes = true;
      }
      if (changes) holds.push('changes');
      if (ignored.length) holds.push('review ignored');
      if (/^[a-zS] /m.test(git(path, 'ls-files', '-v'))) holds.push('index flags');
    } catch {
      holds.push('unreadable or mismatched');
    }
    return { ...tree, evidence, ignored };
  });
}
