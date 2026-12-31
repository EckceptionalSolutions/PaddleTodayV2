import type { AccountBackupSummary } from './account-backup';

export type AccountStatus = {
  auth: 'loading' | 'signed-in' | 'signed-out' | 'unavailable';
  uid: string | null;
  summary?: AccountBackupSummary;
  backup: 'unknown' | 'pending' | 'complete' | 'attention' | 'paused';
};

let status: AccountStatus = { auth: 'loading', uid: null, backup: 'unknown' };
const listeners = new Set<() => void>();

export const accountStatusSnapshot = () => status;
export function subscribeAccountStatus(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function publish(next: AccountStatus) {
  if (next.auth === status.auth && next.uid === status.uid && next.backup === status.backup && next.summary === status.summary) return;
  status = next;
  listeners.forEach(listener => listener());
}
export function setAccountUser(uid: string | null) {
  if (uid && uid === status.uid) return;
  publish({ auth: uid ? 'signed-in' : 'signed-out', uid, backup: 'unknown' });
}
export function setAccountUnavailable() {
  publish({ auth: 'unavailable', uid: null, backup: 'unknown' });
}
export function setAccountBackupStatus(uid: string, backup: AccountStatus['backup'], summary?: AccountBackupSummary) {
  // A late result from a previous account must not describe the current user.
  if (status.auth === 'signed-in' && status.uid === uid) publish({ ...status, backup, summary: summary ?? status.summary });
}

export function accountSupportSubtitle(value: AccountStatus) {
  if (value.auth === 'loading') return 'Checking account status…';
  if (value.auth === 'unavailable') return 'Account sign-in is unavailable in this build.';
  if (value.auth === 'signed-out') return 'Sign in to back up routes and trips.';
  if (value.backup === 'attention') return 'Signed in · Backup needs attention.';
  if (value.backup === 'pending') return 'Signed in · Backup pending.';
  if (value.backup === 'complete') return 'Signed in · Routes and drafts backed up.';
  if (value.backup === 'paused') return 'Signed in · Backup paused.';
  return 'Signed in · Manage your backup.';
}
