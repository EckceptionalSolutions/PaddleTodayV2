import { beforeEach, describe, expect, it } from 'vitest';
import { backupPresentation } from './backup-presentation';
import { accountStatusSnapshot, accountSupportSubtitle, setAccountBackupStatus, setAccountUser } from './account-status';

beforeEach(() => setAccountUser(null));
describe('account support status', () => {
  it('describes a signed-in account and its failed backup accurately', () => {
    setAccountUser('current');
    setAccountBackupStatus('current', 'attention');
    expect(accountSupportSubtitle(accountStatusSnapshot())).toBe('Signed in · Backup needs attention.');
  });
  it('ignores a late backup result from a different account', () => {
    setAccountUser('current');
    setAccountBackupStatus('previous', 'attention');
    expect(accountStatusSnapshot().backup).toBe('unknown');
  });
});

const synced = { routes: 2, drafts: 1, conflicts: 0, updatedAt: null, lastSyncedAt: '2026-12-01T13:00:00Z', pending: false };

describe('account backup display', () => {
  beforeEach(() => {
    setAccountUser('current');
    setAccountBackupStatus('current', 'complete', synced);
  });

  it('updates the counts after a background sync and clears them on account switch', () => {
    setAccountBackupStatus('current', 'complete', { ...synced, routes: 5 });
    expect(accountStatusSnapshot().summary?.routes).toBe(5);
    setAccountUser('other');
    setAccountBackupStatus('current', 'complete', synced);
    expect(accountStatusSnapshot().summary).toBeUndefined();
    expect(accountStatusSnapshot().backup).toBe('unknown');
  });

  it('only confirms completion with a valid full sync timestamp', () => {
    const present = () => backupPresentation(accountStatusSnapshot(), false, false, '');
    expect(present().title).toBe('Backup complete');
    expect(present().timestamp).toBeTruthy();
    for (const lastSyncedAt of [null, '', 'invalid']) {
      setAccountBackupStatus('current', 'complete', { ...synced, lastSyncedAt });
      expect(present()).toMatchObject({ title: 'Backup unconfirmed', timestamp: null });
    }
  });

  it('keeps the previous sync time distinct from current failures and progress', () => {
    const status = accountStatusSnapshot();
    expect(backupPresentation(status, false, false, 'Timed out')).toMatchObject({
      title: 'Backup interrupted', timestamp: expect.any(String),
    });
    expect(backupPresentation(status, true, false, '').title).toBe('Syncing…');
    expect(backupPresentation(status, true, true, '').title).toBe('Deletion pending');
    setAccountBackupStatus('current', 'pending');
    expect(backupPresentation(accountStatusSnapshot(), false, false, '').title).toBe('Changes pending');
  });

  it.each([{ localOnlyDrafts: 1 }, { conflicts: 2 }])('prioritizes review over pending changes for %o', extra => {
    setAccountBackupStatus('current', 'attention', { ...synced, ...extra, pending: true });
    expect(backupPresentation(accountStatusSnapshot(), false, false, '').title).toBe('Review backup');
  });
});
