import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditWorktrees, mergeEvidence } from './worktree-audit.mjs';

describe('worktree audit', () => {
  it('requires an exact squash head and a merge reachable on main', () => {
    const pull = { number: 5, state: 'MERGED', baseRefName: 'main', headRefOid: 'head', mergeCommit: { oid: 'merge' } };
    const included = (sha: string) => sha === 'merge';
    expect(mergeEvidence('head', [pull], included)).toBe('merged #5');
    expect(mergeEvidence('new-head', [pull], included)).toBe('unconfirmed');
    expect(mergeEvidence('head', [{ ...pull, baseRefName: 'release' }], included)).toBe('unconfirmed');
    expect(mergeEvidence('head', [pull], () => false)).toBe('unconfirmed');
  });

  it('reports locks, open PRs, local files and ignored outputs without changing them', () => {
    const root = mkdtempSync(join(tmpdir(), 'paddle-worktree-audit-'));
    const repo = join(root, 'primary');
    const other = join(root, 'linked tree');
    const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' });
    try {
      git('init', '-b', 'main', repo);
      writeFileSync(join(repo, '.gitignore'), '.local/\n*.log\n');
      git('-C', repo, 'add', '.gitignore');
      git('-C', repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', 'commit', '-m', 'fixture');
      git('-C', repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
      git('-C', repo, 'worktree', 'add', '-b', 'review', other);
      git('-C', repo, 'worktree', 'lock', other);
      writeFileSync(join(other, 'unfinished'), 'draft');
      writeFileSync(join(other, 'saved output.log'), 'evidence');
      git('-C', other, 'update-index', '--assume-unchanged', '.gitignore');
      const before = git('-C', other, 'status', '--porcelain', '--ignored');
      const [primary, linked] = auditWorktrees(other, [{ state: 'OPEN', headRefName: 'review' }]);
      expect(primary.holds).toContain('primary');
      expect(linked.evidence).toBe('ancestor');
      expect(linked.holds).toEqual(expect.arrayContaining(['current', 'locked', 'open PR', 'changes', 'review ignored', 'index flags']));
      expect(linked.ignored).toEqual(['saved output.log']);
      expect(git('-C', other, 'status', '--porcelain', '--ignored')).toBe(before);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 30_000);
});
